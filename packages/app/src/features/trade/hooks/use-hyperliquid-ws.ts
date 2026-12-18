import { useEffect, useRef, useState } from "react";
import type { MarketStreamClient, MarketStreamMeta } from "../lib/market-stream-client";
import type { MarketStreamPort } from "@/core/market-stream-port";
import { isRecord } from "@/core/utils/identity";
import {
  cancelMidsFlush,
  useMarketDataStore,
  type OrderbookSnapshotMeta,
} from "@/stores/use-market-data-store";
import { orderbookStoreKey } from "../lib/orderbook-book";
import { normalizeSymbol } from "@0xsignal/shared";
import { isL2BookSnapshotPayload, readBookDegraded, readWireTime } from "../lib/hl-wire";
import { isTradeBatch, toTradeTicks } from "../lib/trade-tick";
import type { WsMarketSubscription } from "@0xsignal/shared";
import type { WsTrade } from "@0xsignal/sdk-hyperliquid/subscription";

export interface UseHyperliquidWsOptions {
  subscription: WsMarketSubscription | null;
  /**
   * Optional message handler. If provided, the hook will NOT auto-route
   * messages to the store — the caller is responsible for handling them.
   * If omitted, messages are routed to the store based on channel.
   */
  onMessage?: (data: unknown, channel: string, meta?: MarketStreamMeta) => void;
  enabled?: boolean;
  onConnectionChange?: (connected: boolean) => void;
  onError?: (error: Error) => void;
}

interface WsSubscription {
  unsubscribe(): void;
}

/**
 * One parse per frame object, shared by every `allMids` registration. The stream
 * client broadcasts the same payload object to all subscribers, so a WeakMap
 * makes the second..Nth subscriber reuse the first subscriber's map (AU7-02).
 */
const parsedMids = new WeakMap<object, Record<string, number>>();

function parseMidsPayload(data: Record<string, unknown>): Record<string, number> {
  const cached = parsedMids.get(data);
  if (cached !== undefined) return cached;
  const parsed: Record<string, number> = {};
  for (const [coin, price] of Object.entries(data)) {
    if (typeof price === "string") parsed[coin] = Number(price) || 0;
  }
  parsedMids.set(data, parsed);
  return parsed;
}

export function bookWriteMeta(payload: unknown): OrderbookSnapshotMeta {
  if (!isRecord(payload)) return {};
  const meta: { time?: number; degraded?: readonly ("fast" | "slow")[] } = {};
  const time = readWireTime(payload.time);
  if (time !== undefined) meta.time = time;
  const degraded = readBookDegraded(payload.degraded);
  if (degraded !== undefined) meta.degraded = degraded;
  return meta;
}

const tradeCoin = (
  batch: readonly WsTrade[],
  meta: MarketStreamMeta | undefined,
  symbol: string | undefined,
): string | null => {
  if (symbol !== undefined) {
    const normalized = normalizeSymbol(symbol);
    if (normalized !== "") return normalized;
  }
  if (meta?.coin !== undefined && meta.coin !== "") return meta.coin;
  const [first] = batch;
  if (first !== undefined && typeof first.coin === "string" && first.coin !== "") return first.coin;
  return null;
};

type UnsupportedStoreChannel = "candle";

/**
 * Channels the store does not route, each with the reason it is dropped. A
 * caller that needs one must pass `onMessage`, so the gap is visible here
 * instead of being a silent no-op.
 */
const UNSUPPORTED_STORE_CHANNELS: Readonly<Record<UnsupportedStoreChannel, string>> = {
  candle: "Candles are owned by the chart feed; callers must pass onMessage to consume them.",
};

const isUnsupportedStoreChannel = (ch: string): ch is UnsupportedStoreChannel =>
  Object.hasOwn(UNSUPPORTED_STORE_CHANNELS, ch);

export function routeMarketMessageToStore(
  data: unknown,
  ch: string,
  meta?: MarketStreamMeta,
  symbol?: string,
  requestedNSigFigs?: number | null,
): void {
  if (isUnsupportedStoreChannel(ch)) return;
  if (ch === "l2Book") {
    const key = orderbookStoreKey(
      symbol !== undefined && symbol !== "" ? symbol : (meta?.coin ?? "unknown"),
      meta?.nSigFigs ?? requestedNSigFigs ?? null,
    );
    if (isL2BookSnapshotPayload(data)) {
      useMarketDataStore
        .getState()
        .applyOrderbookSnapshot(
          key,
          [[...data.levels[0]], [...data.levels[1]]],
          bookWriteMeta(data),
        );
    }
  } else if (ch === "allMids" && isRecord(data)) {
    useMarketDataStore.getState().setAllMids(parseMidsPayload(data));
  } else if (ch === "trades" && isTradeBatch(data)) {
    const coin = tradeCoin(data, meta, symbol);
    if (coin !== null) {
      useMarketDataStore.getState().pushTrades(coin, toTradeTicks(data));
    }
  }
}

type MarketStreamCallbacks = Parameters<MarketStreamClient["subscribe"]>[1];

function openSubscription(
  client: MarketStreamClient,
  subscription: WsMarketSubscription,
  callbacks: MarketStreamCallbacks,
): Promise<WsSubscription> {
  const { channel, symbol, nSigFigs, interval } = subscription;
  return client.subscribe({ channel, symbol, interval, nSigFigs }, callbacks);
}

let liveAllMidsConsumers = 0;

/**
 * Claim one live `allMids` registration and return its cleanup. Releasing the
 * last claim cancels the pending mids frame; the returned cleanup is
 * idempotent, so it is safe to run again and safe after unmount.
 */
export function acquireAllMidsConsumer(cancelFlush: () => void = cancelMidsFlush): () => void {
  liveAllMidsConsumers += 1;
  let released = false;

  return () => {
    if (released) return;
    released = true;
    liveAllMidsConsumers = Math.max(0, liveAllMidsConsumers - 1);
    if (liveAllMidsConsumers === 0) cancelFlush();
  };
}

type MessageHandler = (data: unknown, channel: string, meta?: MarketStreamMeta) => void;
type ConnectionHandler = (connected: boolean) => void;
type ErrorHandler = (error: Error) => void;

interface AllMidsRegistrationCallbacks {
  readonly getMessage?: () => MessageHandler | undefined;
  readonly getConnection?: () => ConnectionHandler | undefined;
  readonly getError?: () => ErrorHandler | undefined;
}

interface AllMidsRegistration {
  active: boolean;
  readonly callbacks: AllMidsRegistrationCallbacks;
}

interface SharedAllMids {
  readonly client: MarketStreamPort;
  readonly registrations: Set<AllMidsRegistration>;
  readonly releaseFlush: () => void;
  subscription: WsSubscription | null;
  connected: boolean | null;
  released: boolean;
}

const sharedAllMids = new Map<MarketStreamPort, SharedAllMids>();

function dispatchAllMidsMessage(
  state: SharedAllMids,
  data: unknown,
  channel: string,
  meta?: MarketStreamMeta,
): void {
  let routed = false;
  for (const registration of state.registrations) {
    if (!registration.active) continue;
    const handler = registration.callbacks.getMessage?.();
    if (handler !== undefined) {
      handler(data, channel, meta);
    } else if (!routed) {
      routeMarketMessageToStore(data, channel, meta);
      routed = true;
    }
  }
}

function dispatchAllMidsConnection(state: SharedAllMids, connected: boolean): void {
  state.connected = connected;
  for (const registration of state.registrations) {
    if (registration.active) registration.callbacks.getConnection?.()?.(connected);
  }
}

function dispatchAllMidsError(state: SharedAllMids, error: Error): void {
  for (const registration of state.registrations) {
    if (registration.active) registration.callbacks.getError?.()?.(error);
  }
}

function openSharedAllMids(state: SharedAllMids): void {
  let pending: Promise<WsSubscription>;
  try {
    pending = state.client.subscribe(
      { channel: "allMids" },
      {
        onMessage: (data, channel, meta) => {
          if (!state.released) dispatchAllMidsMessage(state, data, channel, meta);
        },
        onConnectionChange: (connected) => {
          if (!state.released) dispatchAllMidsConnection(state, connected);
        },
        onError: (error) => {
          if (!state.released) dispatchAllMidsError(state, error);
        },
      },
    );
  } catch (error) {
    const normalized = error instanceof Error ? error : new Error(String(error));
    if (!state.released) {
      dispatchAllMidsConnection(state, false);
      dispatchAllMidsError(state, normalized);
    }
    return;
  }

  void (async () => {
    try {
      const subscription = await pending;
      if (state.released) {
        subscription.unsubscribe();
        return;
      }
      state.subscription = subscription;
    } catch (error) {
      if (state.released) return;
      const normalized = error instanceof Error ? error : new Error(String(error));
      dispatchAllMidsConnection(state, false);
      dispatchAllMidsError(state, normalized);
    }
  })();
}

function registerAllMids(
  client: MarketStreamPort,
  callbacks: AllMidsRegistrationCallbacks = {},
): () => void {
  const existing = sharedAllMids.get(client);
  const isNew = existing === undefined;
  let state: SharedAllMids;
  if (existing === undefined) {
    state = {
      client,
      registrations: new Set(),
      releaseFlush: acquireAllMidsConsumer(),
      subscription: null,
      connected: null,
      released: false,
    };
    sharedAllMids.set(client, state);
  } else {
    state = existing;
  }

  const registration: AllMidsRegistration = { active: true, callbacks };
  state.registrations.add(registration);
  if (state.connected === true) {
    registration.callbacks.getConnection?.()?.(true);
  }
  if (isNew) openSharedAllMids(state);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    registration.active = false;
    state.registrations.delete(registration);
    if (state.registrations.size > 0) return;
    state.released = true;
    if (sharedAllMids.get(client) === state) sharedAllMids.delete(client);
    state.releaseFlush();
    const subscription = state.subscription;
    state.subscription = null;
    subscription?.unsubscribe();
  };
}

/** Share one `allMids` stream claim across every consumer until the last releases. */
export function retainAllMids(
  client: MarketStreamPort | null = useMarketDataStore.getState().marketStreamClient,
  onError?: ErrorHandler,
): () => void {
  if (client === null) return () => {};
  const callbacks: AllMidsRegistrationCallbacks =
    onError === undefined ? {} : { getError: () => onError };
  return registerAllMids(client, callbacks);
}

export function useHyperliquidWs({
  subscription,
  onMessage,
  enabled = true,
  onConnectionChange,
  onError,
}: UseHyperliquidWsOptions) {
  const client = useMarketDataStore((s) => s.marketStreamClient);
  const [isConnected, setIsConnected] = useState(false);
  const isMountedRef = useRef(true);
  const generationRef = useRef(0);
  const wasActiveRef = useRef(false);

  const onMessageRef = useRef(onMessage);
  const onConnectionChangeRef = useRef(onConnectionChange);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onMessageRef.current = onMessage;
    onConnectionChangeRef.current = onConnectionChange;
    onErrorRef.current = onError;
  });

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let ignore = false;
    const generation = generationRef.current + 1;
    generationRef.current = generation;

    const isCurrent = (): boolean =>
      !ignore && isMountedRef.current && generationRef.current === generation;

    const markInactive = (): void => {
      if (!wasActiveRef.current) return;
      wasActiveRef.current = false;
      if (!isMountedRef.current) return;
      setIsConnected(false);
      onConnectionChangeRef.current?.(false);
    };

    const invalidate = (): void => {
      ignore = true;
      if (generationRef.current === generation) generationRef.current = generation + 1;
    };

    if (!enabled || subscription === null || !client) {
      markInactive();
      return invalidate;
    }

    const { channel, symbol, nSigFigs } = subscription;
    if ((symbol === undefined || symbol === "") && channel !== "allMids") {
      markInactive();
      return invalidate;
    }

    wasActiveRef.current = true;

    const handleMessage: MessageHandler = (data, ch, meta) => {
      if (!isCurrent()) return;
      if (onMessageRef.current) {
        onMessageRef.current(data, ch, meta);
        return;
      }
      routeMarketMessageToStore(data, ch, meta, symbol, nSigFigs);
    };

    const handleConnection: ConnectionHandler = (connected) => {
      if (!isCurrent()) return;
      setIsConnected(connected);
      onConnectionChangeRef.current?.(connected);
    };

    const handleError: ErrorHandler = (err) => {
      if (!isCurrent()) return;
      setIsConnected(false);
      onConnectionChangeRef.current?.(false);
      onErrorRef.current?.(err);
    };

    let release: (() => void) | null = null;
    let activeSub: WsSubscription | null = null;

    if (channel === "allMids") {
      release = registerAllMids(client, {
        getMessage: () => (onMessageRef.current === undefined ? undefined : handleMessage),
        getConnection: () => handleConnection,
        getError: () => handleError,
      });
    } else {
      try {
        const pending = openSubscription(client, subscription, {
          onMessage: handleMessage,
          onConnectionChange: handleConnection,
          onError: handleError,
        });

        void (async () => {
          try {
            const created = await pending;
            if (!isCurrent()) {
              created.unsubscribe();
              return;
            }
            activeSub = created;
          } catch (err) {
            if (isCurrent()) handleError(err instanceof Error ? err : new Error(String(err)));
          }
        })();
      } catch (err) {
        handleError(err instanceof Error ? err : new Error(String(err)));
      }
    }

    return () => {
      invalidate();
      release?.();
      if (activeSub !== null) {
        const sub = activeSub;
        activeSub = null;
        sub.unsubscribe();
      }
    };
  }, [enabled, subscription, client]);

  return { isConnected, subscription };
}
