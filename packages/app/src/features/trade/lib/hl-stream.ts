import { create } from "zustand";
import { normalizeSymbol, type WsMarketSubscription } from "@0xsignal/shared";
import { getMarkets } from "@/services/api/market";
import { queryClient } from "@/lib/query-client";
import { queryKeys } from "@/lib/query-keys";
import type {
  MarketStreamCallbacks,
  MarketStreamPort,
  MarketStreamStatus,
  MarketStreamSubscription,
} from "@/core/market-stream-port";
import { createMarketStreamClient, type MarketStreamClient } from "./market-stream-client";
import {
  SubscriptionKey,
  resolveCoinWithoutIndex,
  failureOf,
  type DirectEntry,
  type DirectFailure,
  type DirectHandle,
  type DirectHooks,
} from "./stream-identity";
import type { DirectMarketSink, DirectMarketSinkFactory } from "./hl-stream-types";
import { toCandleParams, toL2BookParams, toMarketFrame, toTradesParams } from "./hl-wire";
export type { DirectMarketSink } from "./hl-stream-types";
export type { MarketStreamCallbacks } from "@/core/market-stream-port";

export const useMarketStreamStatus = create<MarketStreamStatus>(() => ({
  source: "direct",
  state: "idle",
  reason: null,
}));

const updateStatus = (status: MarketStreamStatus): void => {
  useMarketStreamStatus.setState(status);
};

const toError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(String(error));

const failDirectOnly = (
  callbacks: MarketStreamCallbacks,
  reason: string,
): Promise<MarketStreamSubscription> => {
  callbacks.onConnectionChange?.(false);
  callbacks.onError?.(new Error(reason));
  return Promise.resolve({ unsubscribe: () => {} });
};

let coinIndex: Map<string, string> | null = null;
let coinIndexRequest: Promise<Map<string, string>> | null = null;
let coinIndexLoader: (() => ReturnType<typeof getMarkets>) | null = null;
let coinIndexGeneration = 0;

export function setCoinIndexLoader(loader: (() => ReturnType<typeof getMarkets>) | null): void {
  coinIndexLoader = loader;
  coinIndex = null;
  coinIndexRequest = null;
  coinIndexGeneration++;
}

setCoinIndexLoader(() =>
  queryClient.query({
    queryKey: queryKeys.market.meta(),
    queryFn: () => getMarkets(),
    staleTime: 300_000,
  }),
);

function loadCoinIndex(): Promise<Map<string, string>> {
  if (coinIndex !== null) return Promise.resolve(coinIndex);
  if (coinIndexRequest !== null) return coinIndexRequest;

  const generation = coinIndexGeneration;
  const request = (coinIndexLoader ?? getMarkets)()
    .then((markets) => {
      const index = new Map<string, string>();
      for (const market of markets) {
        if (market.isDelisted) continue;
        const wsCoin = market.marketType === "spot" ? market.name : market.rawCoin;
        index.set(market.rawCoin.toLowerCase(), wsCoin);
      }
      if (coinIndexGeneration !== generation) return index;
      coinIndex = index;
      coinIndexRequest = null;
      return index;
    })
    .catch((error: unknown) => {
      if (coinIndexGeneration === generation) coinIndexRequest = null;
      throw error;
    });
  coinIndexRequest = request;
  return request;
}

function peekCoinIndex(): Map<string, string> | null {
  return coinIndex;
}

export async function resolveHlCoin(symbol: string): Promise<string | null> {
  const trimmed = symbol.trim();
  const normalized = normalizeSymbol(symbol);
  if (normalized === "") return null;
  try {
    const index = peekCoinIndex();
    if (index !== null) {
      return index.get(normalized.toLowerCase()) ?? index.get(trimmed.toLowerCase()) ?? null;
    }
    if (resolveCoinWithoutIndex(symbol).kind === "perp") {
      void loadCoinIndex().catch(() => {});
      const mixedCase = trimmed !== trimmed.toUpperCase() && trimmed !== trimmed.toLowerCase();
      return mixedCase && trimmed.toLowerCase() === normalized.toLowerCase() ? trimmed : normalized;
    }
    const resolved = await loadCoinIndex();
    return resolved.get(normalized.toLowerCase()) ?? resolved.get(trimmed.toLowerCase()) ?? null;
  } catch {
    return null;
  }
}

export interface DirectMarketStream {
  subscribe(
    subscription: WsMarketSubscription,
    frameSymbol: string,
    callbacks: MarketStreamCallbacks,
    validated?: boolean,
  ): Promise<MarketStreamSubscription>;
  readonly size: () => number;
}

const directKey = (subscription: WsMarketSubscription): string =>
  subscription.channel === "trades"
    ? `trades:${subscription.symbol ?? ""}`
    : SubscriptionKey.market(subscription);

const broadcast = (entry: DirectEntry, event: unknown): void => {
  const frame = toMarketFrame(entry.subscription, entry.frameSymbol, event);
  if (frame === null) return;
  for (const callbacks of entry.registrations) {
    if (frame.meta === undefined) callbacks.onMessage(frame.data, entry.subscription.channel);
    else callbacks.onMessage(frame.data, entry.subscription.channel, frame.meta);
  }
};

const handleBookFrame = (entry: DirectEntry, event: unknown): void => {
  if (entry.lastBookEvent === event) return;
  entry.lastBookEvent = event;
  broadcast(entry, event);
};

export function createDirectMarketStream(
  sink: DirectMarketSink,
  hooks: DirectHooks = {},
): DirectMarketStream {
  const entries = new Map<string, DirectEntry>();

  const fail = (key: string, entry: DirectEntry, error: Error): void => {
    if (entry.directFailed) return;
    entry.directFailed = true;
    const failure = failureOf(entry);
    const handles = entry.handles;
    entry.handles = [];
    for (const handle of handles) void handle.unsubscribe();
    for (const callbacks of entry.registrations) {
      callbacks.onConnectionChange?.(false);
    }
    hooks.onFailure?.(error, failure);

    if (hooks.fallback === undefined || entry.subscription.channel === "trades") {
      entries.delete(key);
      entry.closed = true;
      for (const callbacks of entry.registrations) callbacks.onError?.(error);
      return;
    }

    for (const callbacks of entry.registrations) {
      const reason = entry.validated ? error.message : `unvalidated:${failure.coin}`;
      void hooks
        .fallback(entry.subscription, callbacks, reason)
        .then((subscription) => {
          if (entry.registrations.has(callbacks) && !entry.closed) {
            entry.fallbacks.set(callbacks, subscription);
            return true;
          }
          subscription.unsubscribe();
          return false;
        })
        .catch((fallbackError: unknown) => {
          callbacks.onError?.(toError(fallbackError));
          return false;
        });
    }
  };

  const startUpstream = (key: string, entry: DirectEntry): Promise<DirectHandle[]> => {
    const subscription = entry.subscription;
    const listener = (event: unknown) => {
      broadcast(entry, event);
    };
    const onError = (error: Error) => {
      fail(key, entry, error);
    };

    if (subscription.channel === "allMids") {
      return sink.allMids(listener, onError).then((handle) => [handle]);
    }
    const coin = subscription.symbol ?? "";

    if (subscription.channel === "trades") {
      return sink.trades(toTradesParams(coin), listener, onError).then((handle) => [handle]);
    }

    if (subscription.channel === "l2Book") {
      return sink
        .l2Book(
          toL2BookParams(coin, subscription.nSigFigs),
          (event) => {
            handleBookFrame(entry, event);
          },
          onError,
        )
        .then((handle) => [handle]);
    }

    return sink
      .candle(toCandleParams(coin, subscription.interval), listener, onError)
      .then((handle) => [handle]);
  };

  const release = (key: string, entry: DirectEntry, callbacks: MarketStreamCallbacks): void => {
    if (!entry.registrations.delete(callbacks)) return;
    callbacks.onConnectionChange?.(false);

    const fallback = entry.fallbacks.get(callbacks);
    entry.fallbacks.delete(callbacks);
    fallback?.unsubscribe();

    if (entry.registrations.size > 0) return;

    entries.delete(key);
    entry.closed = true;
    const handles = entry.handles;
    entry.handles = [];
    for (const handle of handles) void handle.unsubscribe();
    for (const subscription of entry.fallbacks.values()) subscription.unsubscribe();
    entry.fallbacks.clear();
  };

  return {
    subscribe: async (subscription, frameSymbol, callbacks, validated = true) => {
      const key = directKey(subscription);
      const existing = entries.get(key);
      if (existing !== undefined) {
        existing.registrations.add(callbacks);
        if (existing.handles.length > 0) callbacks.onConnectionChange?.(true);
        return {
          unsubscribe: () => {
            release(key, existing, callbacks);
          },
        };
      }

      const entry: DirectEntry = {
        subscription,
        frameSymbol,
        validated,
        registrations: new Set([callbacks]),
        fallbacks: new Map(),
        handles: [],
        lastBookEvent: null,
        closed: false,
        directFailed: false,
      };
      entries.set(key, entry);

      try {
        const handles = await startUpstream(key, entry);
        if (entry.closed) {
          await Promise.all(handles.map((handle) => handle.unsubscribe()));
          return { unsubscribe: () => {} };
        }
        if (entry.directFailed) {
          for (const handle of handles) void handle.unsubscribe();
        } else {
          entry.handles = handles;
        }
        for (const registration of entry.registrations) {
          registration.onConnectionChange?.(!entry.directFailed);
        }
        hooks.onOpen?.();
        return {
          unsubscribe: () => {
            release(key, entry, callbacks);
          },
        };
      } catch (error) {
        const failure = toError(error);
        if (entries.delete(key)) {
          entry.closed = true;
          for (const registration of entry.registrations) {
            registration.onConnectionChange?.(false);
            registration.onError?.(failure);
          }
        }
        hooks.onFailure?.(failure, failureOf(entry));
        throw failure;
      }
    },
    size: () => entries.size,
  };
}

export interface BrowserMarketStreamOptions {
  readonly sink?: DirectMarketSink;
  /** Built only when a direct subscription first needs it. */
  readonly sinkFactory?: DirectMarketSinkFactory;
  readonly backend?: MarketStreamClient;
  readonly resolveCoin?: (symbol: string) => Promise<string | null>;
}

export type BrowserMarketStreamClient = MarketStreamPort;

const wrapBackendCallbacks = (callbacks: MarketStreamCallbacks): MarketStreamCallbacks => ({
  onMessage: callbacks.onMessage,
  onConnectionChange: (connected) => {
    updateStatus({
      source: "backend",
      state: connected ? "connected" : "connecting",
      reason: useMarketStreamStatus.getState().reason,
    });
    callbacks.onConnectionChange?.(connected);
  },
  onError: (error) => {
    updateStatus({ source: "backend", state: "offline", reason: error.message });
    callbacks.onError?.(error);
  },
});

export function createBrowserMarketStreamClient(
  options: BrowserMarketStreamOptions = {},
): BrowserMarketStreamClient {
  const resolveCoin = options.resolveCoin ?? resolveHlCoin;
  const backend = options.backend ?? createMarketStreamClient();

  let sink: DirectMarketSink | null = options.sink ?? null;
  let direct: DirectMarketStream | null = null;
  let directDisabled = false;

  const toBackend = (
    subscription: WsMarketSubscription,
    callbacks: MarketStreamCallbacks,
    reason: string,
    announce = true,
  ): Promise<MarketStreamSubscription> => {
    if (announce) updateStatus({ source: "backend", state: "fallback", reason });
    return backend.subscribe(subscription, wrapBackendCallbacks(callbacks));
  };

  const resolveSink = (): DirectMarketSink => {
    if (sink !== null) return sink;
    const createSink = options.sinkFactory;
    if (createSink === undefined) {
      throw new Error("direct market stream: no sink and no sinkFactory");
    }
    const created = createSink();
    sink = created;
    return created;
  };

  const getDirect = (): DirectMarketStream => {
    if (direct !== null) return direct;
    direct = createDirectMarketStream(resolveSink(), {
      onOpen: () => {
        updateStatus({ source: "direct", state: "connected", reason: null });
      },
      onFailure: (error, failure: DirectFailure) => {
        if (!failure.validated) return;
        directDisabled = true;
        updateStatus({ source: "backend", state: "fallback", reason: error.message });
      },
      fallback: (subscription, callbacks, reason) =>
        toBackend(subscription, callbacks, reason, false),
    });
    return direct;
  };

  const subscribe = async (
    subscription: WsMarketSubscription,
    callbacks: MarketStreamCallbacks,
  ): Promise<MarketStreamSubscription> => {
    if (directDisabled) {
      if (subscription.channel === "trades") {
        return failDirectOnly(
          callbacks,
          useMarketStreamStatus.getState().reason ?? "direct-unavailable",
        );
      }
      return toBackend(
        subscription,
        callbacks,
        useMarketStreamStatus.getState().reason ?? "direct-unavailable",
      );
    }

    const rawSymbol = subscription.symbol?.trim() ?? "";
    const frameSymbol = normalizeSymbol(rawSymbol);
    let resolved = subscription;
    let validated = true;

    if (subscription.channel !== "allMids") {
      const coin = rawSymbol === "" ? null : await resolveCoin(rawSymbol);
      if (coin === null) {
        if (subscription.channel === "trades") {
          return failDirectOnly(callbacks, `unresolved:${frameSymbol}`);
        }
        return toBackend(subscription, callbacks, `unresolved:${frameSymbol}`);
      }
      resolved = { ...subscription, symbol: coin };
      validated = options.resolveCoin !== undefined || peekCoinIndex() !== null;
    }

    const current = useMarketStreamStatus.getState();
    updateStatus({
      source: "direct",
      state: current.state === "connected" ? "connected" : "connecting",
      reason: null,
    });

    try {
      return await getDirect().subscribe(resolved, frameSymbol, callbacks, validated);
    } catch (error) {
      if (!validated) {
        if (subscription.channel === "trades") {
          return failDirectOnly(callbacks, `unvalidated:${frameSymbol}`);
        }
        return toBackend(subscription, callbacks, `unvalidated:${frameSymbol}`, false);
      }
      directDisabled = true;
      if (subscription.channel === "trades") {
        return failDirectOnly(callbacks, toError(error).message);
      }
      return toBackend(subscription, callbacks, toError(error).message);
    }
  };

  return {
    subscribe,
    getStatus: () => useMarketStreamStatus.getState(),
  };
}
