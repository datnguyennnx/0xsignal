import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  HTTP_MAINNET_URL,
  InfoClient,
  REQUEST_TIMEOUT_MS,
  Transport,
} from "@0xsignal/sdk-hyperliquid";
import { bookWriteMeta, useHyperliquidWs } from "./use-hyperliquid-ws";
import { normalizeSymbol } from "@0xsignal/shared";
import { useMarketDataStore, useOrderbookData } from "@/stores/use-market-data-store";
import { orderbookStoreKey } from "../lib/orderbook-book";
import { queryKeys } from "@/lib/query-keys";
import { isL2BookSnapshotPayload, readWireBookFrame } from "../lib/hl-wire";
import {
  DEFAULT_SIG_FIGS,
  MAX_SIG_FIGS,
  MIN_SIG_FIGS,
  isSigFigs,
  type Precision,
} from "@/core/utils/formatters";

export interface TickSizeOption {
  value: number;
  label: string;
  nSigFigs: number | null;
  mantissa: number | null;
}

export function generateTickSizeOptions(price: number): TickSizeOption[] {
  if (!price || price <= 0) return [];
  const mag = Math.floor(Math.log10(price));
  const opts: TickSizeOption[] = [];
  for (const sig of [MAX_SIG_FIGS, 4, 3, MIN_SIG_FIGS]) {
    const step = Number(Math.pow(10, mag - sig + 1).toPrecision(10));
    const label =
      step >= 1000
        ? `${step / 1000}K`
        : step >= 1
          ? String(step)
          : step.toFixed(Math.max(0, -Math.floor(Math.log10(step))));
    opts.push({ value: sig, label, nSigFigs: sig, mantissa: null });
  }
  opts.push({ value: 0, label: "Raw", nSigFigs: null, mantissa: null });
  return opts;
}

interface UseHyperliquidOrderbookOptions {
  controlledNSigFigs?: number | null;
}

/** Wait for the live book snapshot before falling back to the REST seed. */
const ORDERBOOK_SEED_TIMEOUT_MS = 1_500;

let orderbookClient: InfoClient | null = null;

const getOrderbookClient = (): InfoClient => {
  orderbookClient ??= new InfoClient(
    new Transport({ baseUrl: HTTP_MAINNET_URL, timeoutMs: REQUEST_TIMEOUT_MS, retries: 0 }),
  );
  return orderbookClient;
};

const toSubscriptionSigFigs = (value: number | null): Precision | undefined =>
  isSigFigs(value) ? value : undefined;

export function orderbookSeedQueryKey(
  coin: string,
  nSigFigs: number | null,
): ReturnType<typeof queryKeys.market.orderbookSeed> {
  return queryKeys.market.orderbookSeed(orderbookStoreKey(coin, nSigFigs));
}

export function useHyperliquidOrderbook(
  symbol: string,
  enabled = true,
  options: UseHyperliquidOrderbookOptions = {},
) {
  const [rawError, setRawError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [fallbackSeed, setFallbackSeed] = useState<object | null>(null);
  const wsReceivedKey = useRef<string | null>(null);
  const seedRequestedRef = useRef<object | null>(null);
  const activeSeedTokenRef = useRef<object | null>(null);

  const controlledNSigFigs = options.controlledNSigFigs;
  const activeSigFigs = controlledNSigFigs === undefined ? DEFAULT_SIG_FIGS : controlledNSigFigs;

  const coin = useMemo(() => normalizeSymbol(symbol), [symbol]);
  const subscriptionSigFigs = toSubscriptionSigFigs(activeSigFigs);
  const orderbookKey = orderbookStoreKey(coin, subscriptionSigFigs ?? null);

  const orderbook = useOrderbookData(orderbookKey);
  const applySnapshot = useMarketDataStore((s) => s.applyOrderbookSnapshot);
  const queryClient = useQueryClient();
  const seedQueryKey = orderbookSeedQueryKey(coin, subscriptionSigFigs ?? null);
  const seedToken = useMemo(
    () => ({ orderbookKey, enabled, retryToken }),
    [orderbookKey, enabled, retryToken],
  );
  const seedEnabled = fallbackSeed === seedToken;

  const applyRestSnapshot = useCallback(
    (payload: unknown): void => {
      const frame = readWireBookFrame(payload);
      if (frame === null) return;
      applySnapshot(orderbookKey, [[...frame.levels[0]], [...frame.levels[1]]]);
    },
    [applySnapshot, orderbookKey],
  );

  const requestSeed = useCallback((): void => {
    if (!enabled || coin === "" || wsReceivedKey.current === orderbookKey) return;
    if (seedRequestedRef.current === seedToken) return;
    const cached = queryClient.getQueryData(seedQueryKey);
    if (cached !== undefined && cached !== null) {
      seedRequestedRef.current = seedToken;
      applyRestSnapshot(cached);
      return;
    }
    seedRequestedRef.current = seedToken;
    setFallbackSeed(seedToken);
  }, [applyRestSnapshot, coin, enabled, orderbookKey, queryClient, seedQueryKey, seedToken]);

  const handleBookMessage = useCallback(
    (data: unknown, channel: string) => {
      if (channel !== "l2Book" || !isL2BookSnapshotPayload(data)) return;
      wsReceivedKey.current = orderbookKey;
      applySnapshot(orderbookKey, [[...data.levels[0]], [...data.levels[1]]], bookWriteMeta(data));
    },
    [applySnapshot, orderbookKey],
  );

  const handleWsError = useCallback(
    (error: Error) => {
      setRawError(error.message);
      requestSeed();
    },
    [requestSeed],
  );

  const subscription = useMemo(
    () =>
      enabled && coin !== ""
        ? {
            channel: "l2Book" as const,
            symbol: coin,
            nSigFigs: subscriptionSigFigs,
            retryToken,
          }
        : null,
    [enabled, coin, subscriptionSigFigs, retryToken],
  );

  const ws = useHyperliquidWs({
    subscription,
    enabled: enabled && symbol !== "",
    onMessage: handleBookMessage,
    onError: handleWsError,
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    if (enabled && coin !== "") {
      activeSeedTokenRef.current = seedToken;
      const cached = queryClient.getQueryData(seedQueryKey);
      const hasCached = cached !== undefined && cached !== null;
      if (hasCached && wsReceivedKey.current !== orderbookKey) {
        seedRequestedRef.current = seedToken;
        applyRestSnapshot(cached);
      }
      if (!hasCached && wsReceivedKey.current !== orderbookKey) {
        timer = setTimeout(requestSeed, ORDERBOOK_SEED_TIMEOUT_MS);
      }
    }
    return () => {
      if (timer !== null) clearTimeout(timer);
      wsReceivedKey.current = null;
      if (activeSeedTokenRef.current === seedToken) activeSeedTokenRef.current = null;
    };
  }, [
    applyRestSnapshot,
    coin,
    enabled,
    orderbookKey,
    queryClient,
    requestSeed,
    seedQueryKey,
    seedToken,
  ]);

  useQuery({
    queryKey: seedQueryKey,
    queryFn: async () => {
      if (wsReceivedKey.current === orderbookKey) return null;
      const snapshot = await getOrderbookClient().l2Book({
        coin,
        ...(subscriptionSigFigs !== undefined && { nSigFigs: subscriptionSigFigs }),
      });
      if (activeSeedTokenRef.current === seedToken && wsReceivedKey.current !== orderbookKey) {
        applyRestSnapshot(snapshot);
      }
      return snapshot;
    },
    enabled: enabled && coin !== "" && seedEnabled,
    staleTime: Infinity,
    gcTime: 5 * 60 * 1000,
    notifyOnChangeProps: [],
  });

  // A live socket means any last transient failure is already resolved.
  const error = ws.isConnected ? null : rawError;

  const state = useMemo(() => {
    if (error !== null) return { status: "error" as const, error: new Error(error) };
    if (orderbook === undefined) return { status: "loading" as const };
    if (orderbook.bids.length === 0 && orderbook.asks.length === 0) {
      return { status: "empty" as const, reason: "no-results" as const };
    }
    return { status: "ready" as const, data: orderbook, stale: false };
  }, [error, orderbook]);

  const retry = useCallback(() => {
    setRawError(null);
    setRetryToken((token) => token + 1);
  }, []);

  return {
    orderbook,
    state,
    isConnected: ws.isConnected,
    error,
    retry,
    activeSigFigs,
  };
}
