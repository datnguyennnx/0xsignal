import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { normalizeSymbol, type ChartDataPoint } from "@0xsignal/shared";
import { useHyperliquidWs } from "./use-hyperliquid-ws";
import { useCandleHistory, fetchByRange } from "./use-candle-history";
import { encodeCandleKey } from "@/core/utils/instrument";
import { mapToHLInterval, getIntervalMs, type HLInterval } from "@/core/utils/hyperliquid";
import { CANDLE_LOAD_MORE_COOLDOWN_MS, CANDLE_SPINNER_MIN_MS } from "@/lib/timing";
import { useMarketDataStore, useCandleData } from "@/stores/use-market-data-store";

interface UseHyperliquidCandlesOptions {
  symbol: string;
  interval: HLInterval;
  limit?: number;
  enabled?: boolean;
}

const HAS_MORE_KEY_LIMIT = 8;

const isChartDataPointArray = (value: unknown): value is ChartDataPoint[] => Array.isArray(value);

/** One identity while history is pending; a fresh `[]` per render invalidates downstream memos. */
const EMPTY_CANDLES: ChartDataPoint[] = [];

/** Bars queued for the next paint, grouped by key and kept in arrival order. */
const pendingCandleBars = new Map<string, ChartDataPoint[]>();
let candleFrameId: number | null = null;

const commitPendingCandles = (): void => {
  if (pendingCandleBars.size === 0) return;
  const batches = [...pendingCandleBars];
  pendingCandleBars.clear();
  const { appendCandles } = useMarketDataStore.getState();
  for (const [key, bars] of batches) appendCandles(key, bars);
};

/** Coalesce every candle frame in one animation frame into one store write per key. */
export function scheduleCandleAppend(key: string, candles: readonly ChartDataPoint[]): void {
  if (candles.length === 0) return;
  const queued = pendingCandleBars.get(key);
  if (queued === undefined) pendingCandleBars.set(key, [...candles]);
  else queued.push(...candles);

  if (typeof requestAnimationFrame !== "function") {
    commitPendingCandles();
    return;
  }
  if (candleFrameId !== null) return;
  candleFrameId = requestAnimationFrame(() => {
    candleFrameId = null;
    commitPendingCandles();
  });
}

/** Drop a queued candle batch for `key` (all keys when omitted) and idle the frame. */
export function cancelCandleFlush(key?: string): void {
  if (key === undefined) pendingCandleBars.clear();
  else pendingCandleBars.delete(key);
  if (pendingCandleBars.size > 0) return;
  if (candleFrameId !== null) {
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(candleFrameId);
    candleFrameId = null;
  }
}

export function useHyperliquidCandles({
  symbol,
  interval,
  limit = 200,
  enabled = true,
}: UseHyperliquidCandlesOptions) {
  const candleKey = encodeCandleKey(normalizeSymbol(symbol), interval);

  const [isConnected, setIsConnected] = useState(false);
  const [wsError, setWsError] = useState<Error | null>(null);
  const [hasMoreByKey, setHasMoreByKey] = useState<Record<string, boolean>>({});
  const [isFetching, setIsFetching] = useState(false);
  const [retryToken, setRetryToken] = useState(0);

  const hasMore = hasMoreByKey[candleKey] ?? true;

  const isFetchingRef = useRef(false);
  const hasMoreRef = useRef(true);
  const lastLoadMoreTimeRef = useRef<number>(0);
  const fetchIndicatorStartedAtRef = useRef<number>(0);
  const fetchIndicatorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const symbolRef = useRef(symbol);
  const intervalRef = useRef(interval);
  const limitRef = useRef(limit);
  const candleKeyRef = useRef(candleKey);
  const mountedRef = useRef(true);
  const historyIdentityRef = useRef<{ symbol: string; interval: string } | null>(null);
  const rangeAnchorRef = useRef<{
    symbol: string;
    interval: string;
    earliestMs: number;
  } | null>(null);

  useEffect(() => {
    symbolRef.current = symbol;
    intervalRef.current = interval;
    limitRef.current = limit;
    candleKeyRef.current = candleKey;
  }, [symbol, interval, limit, candleKey]);

  useEffect(() => {
    hasMoreRef.current = hasMore;
  }, [hasMore]);

  const setHasMoreForKey = useCallback((key: string, value: boolean) => {
    setHasMoreByKey((prev) => {
      const next = { ...prev, [key]: value };
      // Bound the map to the keys viewed this session; drop the oldest first.
      const keys = Object.keys(next);
      if (keys.length > HAS_MORE_KEY_LIMIT) {
        for (const stale of keys.slice(0, keys.length - HAS_MORE_KEY_LIMIT)) {
          delete next[stale];
        }
      }
      return next;
    });
  }, []);

  // ── Read from store ───────────────────────────────────────────────
  const storedCandles = useCandleData(candleKey);
  const mergeHistoryCandles = useMarketDataStore((s) => s.mergeHistoryCandles);

  // ── Historical data via React Query ───────────────────────────────

  const historical = useCandleHistory(symbol, interval, limit, enabled);
  const {
    data: historyData,
    isLoading: historyLoading,
    error: historyError,
    refetch: refetchHistory,
  } = historical;

  useEffect(() => {
    const previousIdentity = historyIdentityRef.current;
    const identityChanged =
      previousIdentity === null ||
      previousIdentity.symbol !== symbol ||
      previousIdentity.interval !== interval;

    historyIdentityRef.current = { symbol, interval };

    if (identityChanged) {
      // Frames may already have landed on this key. Merge rather than replace so a
      // history page that resolves late cannot wipe them (wholesale only when empty).
      if (historyData !== undefined) mergeHistoryCandles(candleKey, historyData);
      // The recent page spans the last `limit` bars ending now; backfill must stop there.
      rangeAnchorRef.current = {
        symbol,
        interval,
        earliestMs: Date.now() - limit * getIntervalMs(interval),
      };
      return;
    }

    if (historyData === undefined) return;

    // A backfill may have landed before the recent page resolved, and live frames may
    // already have updated the forming bar: merge without regressing either.
    mergeHistoryCandles(candleKey, historyData);

    if (historyData.length > 0) {
      const historyEarliestMs = historyData[0].time * 1000;
      const anchor = rangeAnchorRef.current;
      const anchorEarliestMs =
        anchor !== null && anchor.symbol === symbol && anchor.interval === interval
          ? anchor.earliestMs
          : historyEarliestMs;
      rangeAnchorRef.current = {
        symbol,
        interval,
        earliestMs: Math.min(anchorEarliestMs, historyEarliestMs),
      };
    }
  }, [historyData, symbol, interval, candleKey, limit, mergeHistoryCandles]);

  // ── WS subscription ───────────────────────────────────────────────

  const hlInterval = useMemo(() => mapToHLInterval(interval), [interval]);
  const coin = useMemo(() => normalizeSymbol(symbol), [symbol]);
  const currentCoinRef = useRef(coin);

  useEffect(() => {
    currentCoinRef.current = coin;
  }, [coin]);

  const subscription = useMemo(
    () =>
      enabled && coin !== ""
        ? {
            channel: "candle" as const,
            symbol: coin,
            interval: hlInterval,
            // Part of the identity on purpose: bumping retryToken re-subscribes the stream.
            retryToken,
          }
        : null,
    [enabled, coin, hlInterval, retryToken],
  );

  const handleMessage = useCallback(
    (
      rawData: unknown,
      channel: string,
      meta?: { nSigFigs?: number; interval?: string; coin?: string },
    ) => {
      if (channel !== "candle") return;
      if (meta?.interval !== undefined && meta.interval !== hlInterval) return;
      if (meta?.coin !== undefined && meta.coin !== currentCoinRef.current) return;

      if (isChartDataPointArray(rawData) && rawData.length > 0) {
        scheduleCandleAppend(candleKey, rawData);
      }
    },
    [hlInterval, candleKey],
  );

  // A queued batch belongs to the identity that produced it; drop it when that
  // identity goes away so stale bars never land on the next key.
  useEffect(() => {
    if (!enabled) cancelCandleFlush(candleKey);
    return () => {
      cancelCandleFlush(candleKey);
    };
  }, [enabled, candleKey]);

  const handleConnectionChange = useCallback((c: boolean) => {
    setIsConnected(c);
  }, []);
  const handleError = useCallback((e: Error) => {
    setWsError(e);
  }, []);

  const retry = useCallback(() => {
    setWsError(null);
    void refetchHistory();
    setRetryToken((token) => token + 1);
  }, [refetchHistory]);

  useHyperliquidWs({
    subscription,
    onMessage: handleMessage,
    enabled: enabled && symbol !== "",
    onConnectionChange: handleConnectionChange,
    onError: handleError,
  });

  // ── Load more ──────────────────────────────────────────────────────

  const setFetchingWithMinimumDuration = useCallback((next: boolean) => {
    if (!mountedRef.current) return;
    if (next) {
      if (fetchIndicatorTimerRef.current) {
        clearTimeout(fetchIndicatorTimerRef.current);
        fetchIndicatorTimerRef.current = null;
      }
      fetchIndicatorStartedAtRef.current = Date.now();
      setIsFetching(true);
      return;
    }

    const elapsed = Date.now() - fetchIndicatorStartedAtRef.current;
    const remaining = CANDLE_SPINNER_MIN_MS - elapsed;
    if (remaining <= 0) {
      setIsFetching(false);
      return;
    }

    if (fetchIndicatorTimerRef.current) {
      clearTimeout(fetchIndicatorTimerRef.current);
    }
    fetchIndicatorTimerRef.current = setTimeout(() => {
      fetchIndicatorTimerRef.current = null;
      if (mountedRef.current) setIsFetching(false);
    }, remaining);
  }, []);

  const loadMore = useCallback(
    async (count: number = 200) => {
      if (!mountedRef.current) return;
      if (isFetchingRef.current || !hasMoreRef.current) return;
      if (Date.now() - lastLoadMoreTimeRef.current < CANDLE_LOAD_MORE_COOLDOWN_MS) return;

      const targetSymbol = symbolRef.current;
      const targetInterval = intervalRef.current;
      const targetKey = candleKeyRef.current;
      const intervalMs = getIntervalMs(targetInterval);

      // The requested frontier is known before the recent page resolves: either the
      // tracked backfill boundary or the start of the pending `limit`-bar window.
      const anchor = rangeAnchorRef.current;
      const anchorEarliestMs =
        anchor !== null && anchor.symbol === targetSymbol && anchor.interval === targetInterval
          ? anchor.earliestMs
          : Date.now() - limitRef.current * intervalMs;
      const endTime = anchorEarliestMs - 1;
      const startTime = endTime - count * intervalMs;

      isFetchingRef.current = true;
      setFetchingWithMinimumDuration(true);
      lastLoadMoreTimeRef.current = Date.now();

      const hlInt = mapToHLInterval(targetInterval);

      try {
        const older = await fetchByRange(targetSymbol, hlInt, startTime, endTime);

        if (
          !mountedRef.current ||
          targetKey !== candleKeyRef.current ||
          targetSymbol !== symbolRef.current ||
          targetInterval !== intervalRef.current
        ) {
          return;
        }

        if (older.length === 0) {
          setHasMoreForKey(targetKey, false);
          return;
        }

        // Move the frontier behind this request so the next window cannot overlap it.
        rangeAnchorRef.current = {
          symbol: targetSymbol,
          interval: targetInterval,
          earliestMs: startTime,
        };

        const store = useMarketDataStore.getState();
        const existing = new Set((store.candleData[targetKey] ?? []).map((d) => d.time));
        const filtered = older.filter((d) => !existing.has(d.time));

        if (filtered.length === 0) {
          const earliestFetchedTime = older[0]?.time;
          if (earliestFetchedTime === undefined || earliestFetchedTime * 1000 >= anchorEarliestMs) {
            setHasMoreForKey(targetKey, false);
          }
          return;
        }

        store.appendCandles(targetKey, filtered);
      } catch (err) {
        if (mountedRef.current) console.error("Failed to load more:", err);
      } finally {
        isFetchingRef.current = false;
        setFetchingWithMinimumDuration(false);
      }
    },
    [setFetchingWithMinimumDuration, setHasMoreForKey],
  );

  // ── Cleanup ────────────────────────────────────────────────────────

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (fetchIndicatorTimerRef.current) {
        clearTimeout(fetchIndicatorTimerRef.current);
        fetchIndicatorTimerRef.current = null;
      }
    };
  }, []);

  return {
    data: storedCandles ?? EMPTY_CANDLES,
    isLoading: historyLoading,
    isConnected,
    error: wsError ?? historyError,
    loadMore,
    retry,
    hasMore,
    isFetching,
  };
}
