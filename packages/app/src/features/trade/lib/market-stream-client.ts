import type {
  MarketStreamCallbacks,
  MarketStreamMeta,
  MarketStreamPort,
  MarketStreamSubscription,
} from "@/core/market-stream-port";

export type { MarketStreamMeta } from "@/core/market-stream-port";
import { mapToHLInterval } from "@/core/utils/hyperliquid";
import { isRecord } from "@/core/utils/identity";
import { API_BASE } from "@/lib/api-base";
import { isPageHidden, onPageResume, onPageVisibilityChange } from "@/lib/page-visibility";
import { MARKET_STALE_MS, nextReconnectDelay } from "@/lib/timing";
import { normalizeSymbol, type WsMarketSubscription } from "@0xsignal/shared";
import { SubscriptionKey } from "./stream-identity";
import {
  decodeMarketWsMessage,
  getControlType,
  parseIncomingMessage,
  unwrapTickerPayload,
  type ControlType,
} from "../utils/market-stream-decoder";
import { convertToCandlePayload } from "./hl-wire";

/**
 * When `VITE_API_URL` is explicitly configured (even in dev mode), connect
 * directly to the API server — no dev proxy. Otherwise, construct a relative
 * URL through the Vite dev proxy.
 */
const createMarketStreamWsUrl = (
  apiBase: string,
  locationLike: Pick<Location, "protocol" | "host"> | undefined,
): string => {
  if (apiBase.startsWith("/")) {
    const protocol = locationLike?.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${locationLike?.host ?? "localhost"}${apiBase}/ws/market`;
  }

  const wsUrl = new URL(apiBase);
  wsUrl.protocol = wsUrl.protocol === "https:" ? "wss:" : "ws:";
  wsUrl.pathname = `${wsUrl.pathname.replace(/\/+$/, "")}/ws/market`;
  wsUrl.search = "";
  wsUrl.hash = "";

  return wsUrl.toString();
};

const resolveWsApiBase = (): string => API_BASE;

const WS_API_BASE = resolveWsApiBase();
const MARKET_STREAM_WS_URL = createMarketStreamWsUrl(WS_API_BASE, globalThis.location);

// ── Subscription identity ────────────────────────────────────────────
// One socket carries every subscription for an endpoint, so frames are
// routed by the identity echoed on the wire, never by socket instance.

type WireSubscription = WsMarketSubscription & { readonly dex?: string };

const toWireSubscription = (subscription: WireSubscription): WireSubscription => {
  const symbol = normalizeSymbol(subscription.symbol ?? "");
  if (subscription.channel === "allMids") {
    const dex = subscription.dex;
    return dex === undefined || dex === "" ? { channel: "allMids" } : { channel: "allMids", dex };
  }
  if (subscription.channel === "l2Book") {
    return {
      channel: "l2Book",
      symbol,
      ...(subscription.nSigFigs != null && { nSigFigs: subscription.nSigFigs }),
    };
  }
  return { channel: "candle", symbol, interval: subscription.interval ?? "1m" };
};

// ── Shared WebSocket connection pool ─────────────────────────────────
// One socket per server endpoint carries every subscription. Individual
// subscriptions are released by key; the socket closes when none remain.

type SubscriptionChannel = WsMarketSubscription["channel"];

const isSubscriptionChannel = (value: string): value is SubscriptionChannel =>
  value === "candle" || value === "l2Book" || value === "allMids" || value === "trades";

interface SubscriptionRegistration {
  readonly callbacks: MarketStreamCallbacks;
  pendingDelivery: (() => void) | null;
}

interface SharedSubscription {
  readonly subscription: WsMarketSubscription;
  refCount: number;
  readonly registrations: Set<SubscriptionRegistration>;
}

interface ChannelSubscriptionIndex {
  readonly all: Set<SharedSubscription>;
  readonly byCoin: Map<string, Set<SharedSubscription>>;
  readonly byInterval: Map<string, Set<SharedSubscription>>;
  readonly byPrecision: Map<number | null, Set<SharedSubscription>>;
}

interface SharedConnection {
  readonly url: string;
  socket: WebSocket | null;
  readonly subscriptions: Map<string, SharedSubscription>;
  readonly subscriptionsByChannel: Map<SubscriptionChannel, ChannelSubscriptionIndex>;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  reconnectAttempt: number;
  cancelled: boolean;
  lastInboundAt: number;
  detachListeners: (() => void) | null;
}

const connectionPool = new Map<string, SharedConnection>();

const createChannelIndex = (): ChannelSubscriptionIndex => ({
  all: new Set(),
  byCoin: new Map(),
  byInterval: new Map(),
  byPrecision: new Map(),
});

const addToBucket = <K>(
  buckets: Map<K, Set<SharedSubscription>>,
  key: K,
  shared: SharedSubscription,
): void => {
  let bucket = buckets.get(key);
  if (bucket === undefined) {
    bucket = new Set();
    buckets.set(key, bucket);
  }
  bucket.add(shared);
};

const removeFromBucket = <K>(
  buckets: Map<K, Set<SharedSubscription>>,
  key: K,
  shared: SharedSubscription,
): void => {
  const bucket = buckets.get(key);
  if (bucket === undefined) return;
  bucket.delete(shared);
  if (bucket.size === 0) buckets.delete(key);
};

const indexSubscription = (entry: SharedConnection, shared: SharedSubscription): void => {
  const subscription = shared.subscription;
  let index = entry.subscriptionsByChannel.get(subscription.channel);
  if (index === undefined) {
    index = createChannelIndex();
    entry.subscriptionsByChannel.set(subscription.channel, index);
  }
  index.all.add(shared);
  if (subscription.symbol !== undefined) addToBucket(index.byCoin, subscription.symbol, shared);
  if (subscription.interval !== undefined) {
    addToBucket(index.byInterval, subscription.interval, shared);
  }
  addToBucket(index.byPrecision, subscription.nSigFigs ?? null, shared);
};

const unindexSubscription = (entry: SharedConnection, shared: SharedSubscription): void => {
  const subscription = shared.subscription;
  const index = entry.subscriptionsByChannel.get(subscription.channel);
  if (index === undefined) return;
  index.all.delete(shared);
  if (subscription.symbol !== undefined) {
    removeFromBucket(index.byCoin, subscription.symbol, shared);
  }
  if (subscription.interval !== undefined) {
    removeFromBucket(index.byInterval, subscription.interval, shared);
  }
  removeFromBucket(index.byPrecision, subscription.nSigFigs ?? null, shared);
  if (index.all.size === 0) entry.subscriptionsByChannel.delete(subscription.channel);
};

const forEachRegistration = (
  entry: SharedConnection,
  callback: (callbacks: MarketStreamCallbacks) => void,
): void => {
  for (const shared of entry.subscriptions.values()) {
    for (const registration of shared.registrations) {
      callback(registration.callbacks);
    }
  }
};

const sendSubscriptionFrame = (
  socket: WebSocket,
  type: "subscribe" | "unsubscribe",
  subscription: WsMarketSubscription,
): void => {
  socket.send(JSON.stringify({ type, subscription }));
};

type DecodedMarketMessage = Extract<ReturnType<typeof decodeMarketWsMessage>, { kind: "market" }>;

type PreparedMarketMessage =
  | {
      readonly channel: "l2Book";
      readonly payload: unknown;
      readonly meta: MarketStreamMeta | undefined;
    }
  | { readonly channel: "allMids"; readonly payload: unknown }
  | {
      readonly channel: "candle";
      readonly payload: unknown;
      readonly meta: MarketStreamMeta | undefined;
    };

const matchesSubscription = (
  subscription: WsMarketSubscription,
  meta: MarketStreamMeta | undefined,
): boolean => {
  if (meta === undefined) return true;
  if (meta.coin !== undefined && meta.coin !== subscription.symbol) return false;
  if (meta.interval !== undefined && meta.interval !== subscription.interval) return false;
  if (meta.nSigFigs !== undefined) {
    return (subscription.nSigFigs ?? null) === meta.nSigFigs;
  }
  return true;
};

const prepareMarketMessage = (decoded: DecodedMarketMessage): PreparedMarketMessage | null => {
  if (decoded.channel === "l2Book") {
    return { channel: "l2Book", payload: decoded.payload, meta: decoded.meta };
  }
  if (decoded.channel === "allMids") {
    return { channel: "allMids", payload: unwrapTickerPayload(decoded.payload) };
  }
  const candles = convertToCandlePayload(decoded.payload);
  if (candles.length === 0) return null;
  return { channel: "candle", payload: candles, meta: decoded.meta };
};

const deliverMarketMessage = (
  prepared: PreparedMarketMessage,
  callbacks: MarketStreamCallbacks,
): void => {
  if (prepared.channel === "allMids") {
    callbacks.onMessage(prepared.payload, "allMids");
    return;
  }
  callbacks.onMessage(prepared.payload, prepared.channel, prepared.meta);
};

const deliverOrCoalesce = (
  prepared: PreparedMarketMessage,
  registration: SubscriptionRegistration,
): void => {
  if (isPageHidden()) {
    registration.pendingDelivery = () => {
      deliverMarketMessage(prepared, registration.callbacks);
    };
    return;
  }
  deliverMarketMessage(prepared, registration.callbacks);
};

const flushRetainedFrames = (): void => {
  for (const entry of connectionPool.values()) {
    for (const shared of entry.subscriptions.values()) {
      for (const registration of shared.registrations) {
        const pending = registration.pendingDelivery;
        registration.pendingDelivery = null;
        pending?.();
      }
    }
  }
};

let visibilityWatcherAttached = false;

const ensureVisibilityWatcher = (): void => {
  if (visibilityWatcherAttached) return;
  if (typeof document === "undefined" || typeof document.addEventListener !== "function") return;
  visibilityWatcherAttached = true;
  onPageVisibilityChange((hidden) => {
    if (!hidden) flushRetainedFrames();
  });
};

const declaredChannelOf = (parsed: unknown): string | null => {
  if (!isRecord(parsed)) return null;
  const channel = parsed.channel;
  if (typeof channel === "string") return channel;
  const nested = parsed.payload;
  if (isRecord(nested) && typeof nested.channel === "string") return nested.channel;
  return null;
};

const EMPTY_SUBSCRIPTIONS: ReadonlySet<SharedSubscription> = new Set();

const candidateSubscriptions = (
  index: ChannelSubscriptionIndex,
  meta: MarketStreamMeta | undefined,
): ReadonlySet<SharedSubscription> => {
  if (meta === undefined) return index.all;
  if (meta.coin !== undefined) return index.byCoin.get(meta.coin) ?? EMPTY_SUBSCRIPTIONS;
  if (meta.nSigFigs !== undefined) {
    return index.byPrecision.get(meta.nSigFigs) ?? EMPTY_SUBSCRIPTIONS;
  }
  if (meta.interval !== undefined) {
    return index.byInterval.get(meta.interval) ?? EMPTY_SUBSCRIPTIONS;
  }
  return index.all;
};

const dispatchMarketMessage = (entry: SharedConnection, parsed: unknown): void => {
  ensureVisibilityWatcher();
  const declared = declaredChannelOf(parsed);
  const channels: SubscriptionChannel[] = [];
  if (declared === null) {
    channels.push(...entry.subscriptionsByChannel.keys());
  } else if (isSubscriptionChannel(declared) && entry.subscriptionsByChannel.has(declared)) {
    channels.push(declared);
  }

  for (const channel of channels) {
    const index = entry.subscriptionsByChannel.get(channel);
    if (index === undefined) continue;
    const decoded = decodeMarketWsMessage(parsed, channel);
    if (decoded.kind !== "market") continue;
    const prepared = prepareMarketMessage(decoded);
    if (prepared === null) continue;
    for (const shared of candidateSubscriptions(index, decoded.meta)) {
      if (!matchesSubscription(shared.subscription, decoded.meta)) continue;
      for (const registration of shared.registrations) {
        deliverOrCoalesce(prepared, registration);
      }
    }
  }
};

const dispatchMessage = (entry: SharedConnection, raw: string): void => {
  const parsed = parseIncomingMessage(raw);
  const control: ControlType | null = getControlType(parsed);
  if (control !== null) {
    if (control === "ready") {
      forEachRegistration(entry, (callbacks) => callbacks.onConnectionChange?.(true));
    } else if (control === "error") {
      const reported =
        isRecord(parsed) && typeof parsed.message === "string" ? parsed.message : null;
      const message = reported ?? "Market stream reported an error";
      forEachRegistration(entry, (callbacks) => {
        callbacks.onConnectionChange?.(false);
        callbacks.onError?.(new Error(message));
      });
    } else if (control === "reconnecting") {
      forEachRegistration(entry, (callbacks) => callbacks.onConnectionChange?.(false));
    }
    return;
  }

  dispatchMarketMessage(entry, parsed);
};

function attachSharedListeners(entry: SharedConnection, socket: WebSocket): () => void {
  const handleOpen = (): void => {
    if (entry.cancelled || entry.socket !== socket) return;
    entry.reconnectAttempt = 0;

    for (const shared of entry.subscriptions.values()) {
      sendSubscriptionFrame(socket, "subscribe", shared.subscription);
    }

    forEachRegistration(entry, (callbacks) => callbacks.onConnectionChange?.(true));
  };

  const handleMessage = (event: MessageEvent<string>): void => {
    if (entry.cancelled || entry.socket !== socket) return;
    // Every inbound frame proves the socket is alive; resume probes compare
    // this stamp instead of trusting a `readyState` that can lie after sleep.
    entry.lastInboundAt = Date.now();
    dispatchMessage(entry, event.data);
  };

  const handleClose = (): void => {
    if (entry.socket !== socket) return;
    entry.socket = null;
    entry.detachListeners = null;
    if (!entry.cancelled) scheduleReconnect(entry);
    forEachRegistration(entry, (callbacks) => callbacks.onConnectionChange?.(false));
  };

  const handleError = (): void => {
    if (entry.cancelled || entry.socket !== socket) return;
    forEachRegistration(entry, (callbacks) => {
      callbacks.onConnectionChange?.(false);
      callbacks.onError?.(new Error("Market WebSocket connection failed"));
    });
  };

  socket.addEventListener("open", handleOpen);
  socket.addEventListener("message", handleMessage);
  socket.addEventListener("close", handleClose);
  socket.addEventListener("error", handleError);

  return () => {
    socket.removeEventListener("open", handleOpen);
    socket.removeEventListener("message", handleMessage);
    socket.removeEventListener("close", handleClose);
    socket.removeEventListener("error", handleError);
  };
}

function openConnection(entry: SharedConnection): void {
  const socket = new WebSocket(entry.url);
  entry.socket = socket;
  try {
    entry.detachListeners = attachSharedListeners(entry, socket);
  } catch (error) {
    entry.socket = null;
    entry.detachListeners = null;
    if (socket.readyState <= WebSocket.OPEN) socket.close();
    throw error;
  }
}

function scheduleReconnect(entry: SharedConnection): void {
  if (entry.cancelled || entry.reconnectTimer !== null) return;
  const delay = nextReconnectDelay(entry.reconnectAttempt);
  entry.reconnectAttempt++;
  entry.reconnectTimer = setTimeout(() => {
    entry.reconnectTimer = null;
    if (entry.cancelled) return;
    openConnection(entry);
  }, delay);
}

/**
 * Drop a socket that stopped producing frames without ever firing `close`
 * (OS sleep, network change) and reopen it immediately. The subscription map
 * is untouched, so refcounts and registrations survive; the `open` handler
 * replays every subscribe frame.
 */
const replaceStaleConnection = (entry: SharedConnection): void => {
  const stale = entry.socket;
  const detach = entry.detachListeners;

  // Clear bookkeeping first: a synthetic `close` from the old socket must not
  // schedule a competing reconnect.
  entry.socket = null;
  entry.detachListeners = null;
  if (entry.reconnectTimer !== null) {
    clearTimeout(entry.reconnectTimer);
    entry.reconnectTimer = null;
  }

  detach?.();
  stale?.close();

  // A freshly opened socket restarts the liveness budget.
  entry.reconnectAttempt = 0;
  entry.lastInboundAt = Date.now();
  openConnection(entry);
};

/**
 * A socket that produced no inbound frame for this long is presumed dead even
 * when it still reports `readyState === OPEN` (OS sleep, network change). The
 * threshold is 2× the 30s SDK keepalive plus margin.
 */
const reconnectStaleConnections = (maxAgeMs: number = MARKET_STALE_MS): void => {
  const now = Date.now();
  for (const entry of connectionPool.values()) {
    if (entry.cancelled || entry.subscriptions.size === 0) continue;
    if (now - entry.lastInboundAt <= maxAgeMs) continue;
    replaceStaleConnection(entry);
  }
};

let resumeReconnectAttached = false;

/**
 * `createMarketStreamClient` is a tab-lifetime singleton, so the resume probe
 * is registered once and never detached. `onPageResume` already spans both
 * `visibilitychange` and `pageshow`.
 */
const ensureResumeReconnect = (): void => {
  if (resumeReconnectAttached) return;
  if (typeof document === "undefined" || typeof document.addEventListener !== "function") return;
  resumeReconnectAttached = true;
  onPageResume(() => {
    reconnectStaleConnections();
  });
};

const rollbackAcquisition = (
  entry: SharedConnection,
  key: string,
  shared: SharedSubscription,
  registration: SubscriptionRegistration,
  isNewSubscription: boolean,
): void => {
  shared.registrations.delete(registration);
  registration.pendingDelivery = null;
  shared.refCount--;
  if (isNewSubscription) {
    entry.subscriptions.delete(key);
    unindexSubscription(entry, shared);
  }
  if (entry.subscriptions.size > 0) return;

  entry.cancelled = true;
  if (entry.reconnectTimer !== null) {
    clearTimeout(entry.reconnectTimer);
    entry.reconnectTimer = null;
  }
  const socket = entry.socket;
  entry.socket = null;
  const detach = entry.detachListeners;
  entry.detachListeners = null;
  detach?.();
  if (socket !== null && socket.readyState <= WebSocket.OPEN) socket.close();
  connectionPool.delete(entry.url);
};

function acquireConnection(
  subscription: WsMarketSubscription,
  callbacks: MarketStreamCallbacks,
): { release: () => void } {
  let entry = connectionPool.get(MARKET_STREAM_WS_URL);
  if (entry === undefined) {
    entry = {
      url: MARKET_STREAM_WS_URL,
      socket: null,
      subscriptions: new Map(),
      subscriptionsByChannel: new Map(),
      reconnectTimer: null,
      reconnectAttempt: 0,
      cancelled: false,
      lastInboundAt: Date.now(),
      detachListeners: null,
    };
    connectionPool.set(MARKET_STREAM_WS_URL, entry);
  }

  const connection = entry;
  const key = SubscriptionKey.market(subscription);
  let shared = connection.subscriptions.get(key);
  const isNewSubscription = shared === undefined;
  if (shared === undefined) {
    shared = { subscription, refCount: 0, registrations: new Set() };
    connection.subscriptions.set(key, shared);
    indexSubscription(connection, shared);
  }

  const registration: SubscriptionRegistration = { callbacks, pendingDelivery: null };
  shared.refCount++;
  shared.registrations.add(registration);
  ensureVisibilityWatcher();

  try {
    const socket = connection.socket;
    if (socket === null) {
      if (connection.reconnectTimer === null) openConnection(connection);
    } else if (socket.readyState === WebSocket.OPEN) {
      if (isNewSubscription) {
        sendSubscriptionFrame(socket, "subscribe", subscription);
      }
      callbacks.onConnectionChange?.(true);
    }
  } catch (error) {
    rollbackAcquisition(connection, key, shared, registration, isNewSubscription);
    throw error;
  }

  return {
    release: () => {
      releaseSubscription(connection, key, registration);
    },
  };
}

function releaseSubscription(
  entry: SharedConnection,
  key: string,
  registration: SubscriptionRegistration,
): void {
  const shared = entry.subscriptions.get(key);
  if (shared === undefined || !shared.registrations.delete(registration)) return;

  registration.pendingDelivery = null;
  shared.refCount--;
  if (shared.refCount <= 0) {
    entry.subscriptions.delete(key);
    unindexSubscription(entry, shared);

    const socket = entry.socket;
    if (socket !== null && socket.readyState === WebSocket.OPEN) {
      sendSubscriptionFrame(socket, "unsubscribe", shared.subscription);
    }

    if (entry.subscriptions.size === 0) {
      entry.cancelled = true;
      if (entry.reconnectTimer !== null) {
        clearTimeout(entry.reconnectTimer);
        entry.reconnectTimer = null;
      }
      entry.socket = null;
      if (socket !== null && socket.readyState <= WebSocket.OPEN) {
        socket.close();
      }
      connectionPool.delete(entry.url);
    }
  }

  registration.callbacks.onConnectionChange?.(false);
}

const createWebSocketSubscription = (
  subscription: WsMarketSubscription,
  callbacks: MarketStreamCallbacks,
): MarketStreamSubscription => {
  const conn = acquireConnection(toWireSubscription(subscription), callbacks);
  let released = false;

  return {
    unsubscribe() {
      if (released) return;
      released = true;
      conn.release();
    },
  };
};

/**
 * Optional so delegating wrappers that only implement `subscribe` remain
 * assignable; every client from `createMarketStreamClient` provides it.
 */
export type MarketStreamClient = Pick<MarketStreamPort, "subscribe" | "reconnectIfStale">;

/** The concrete tab-lifetime client always exposes the liveness probe. */
type ResilientMarketStreamClient = Required<MarketStreamClient>;

export function createMarketStreamClient(): ResilientMarketStreamClient {
  ensureResumeReconnect();

  return {
    subscribe: (subscription, callbacks) => {
      // Only default interval for candle channel — l2Book and allMids must not
      // carry an interval param (the backend rejects l2Book with interval).
      const normalizedSubscription =
        subscription.channel === "candle"
          ? { ...subscription, interval: mapToHLInterval(subscription.interval ?? "1m") }
          : subscription;
      return new Promise<MarketStreamSubscription>((resolve) => {
        resolve(createWebSocketSubscription(normalizedSubscription, callbacks));
      });
    },
    reconnectIfStale: (maxAgeMs) => {
      reconnectStaleConnections(maxAgeMs);
    },
  };
}
