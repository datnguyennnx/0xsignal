import { useCallback, useEffect } from "react";
import { queryClient } from "@/lib/query-client";
import { matchRouteRecord, ROUTES, type RouteHandle } from "@/lib/routes";
import { queryKeys } from "@/lib/query-keys";
import {
  findMarketByCoin,
  getMarkets,
  getMarketPrice,
  getTradeAnnotation,
  marketPriceFromLive,
} from "@/services/api/market";
import { normalizeSymbol, parseSymbol, type AggregatedMarket } from "@0xsignal/shared";
import { CHART_CANDLE_LIMIT, isSpot } from "@/core/utils/instrument";
import { mapToHLInterval, type HLInterval } from "@/core/utils/hyperliquid";

/** How long the idle scheduler may wait for a free window before forcing the run. */
const IDLE_TIMEOUT_MS = 2000;

/** Idle route warming waits for a long quiet beat so boot and first interaction stay uncontended. */
export const LIGHT_IDLE_DELAY_MS = 8_000;

const DEFAULT_CANDLE_INTERVAL = "1h";
// The price query outlives boot; keeping the hook's window avoids pinning a stale ticker.
const PRICE_STALE_MS = 60_000;

/**
 * The candle query the boot prefetch warms. It shares `CHART_CANDLE_LIMIT` with
 * the chart hook, so the prefetched key is exactly the one the chart reads.
 */
export function candlePrefetchTarget(rawCoin: string): {
  readonly queryKey: readonly unknown[];
  readonly symbol: string;
  readonly interval: HLInterval;
  readonly limit: number;
} {
  const symbol = normalizeSymbol(rawCoin);
  const interval = mapToHLInterval(DEFAULT_CANDLE_INTERVAL);
  return {
    queryKey: queryKeys.market.candles(symbol, interval, CHART_CANDLE_LIMIT),
    symbol,
    interval,
    limit: CHART_CANDLE_LIMIT,
  };
}

/** Accepts a perp, spot or HIP-3 trade path; other paths return null. */
function tradeCoinFromPath(pathname: string): string | null {
  const segments = pathname.split("/").filter((segment) => segment !== "");
  if (segments[0] !== "trade" || segments.length < 2) return null;
  return segments.length >= 3 ? `${segments[1]}/${segments[2]}` : segments[1];
}

function prefetchPriceIfNeeded(
  rawCoin: string,
  markets: readonly AggregatedMarket[] | undefined,
): void {
  const cachedMarkets =
    markets ?? queryClient.getQueryData<AggregatedMarket[]>(queryKeys.market.meta());
  const market = findMarketByCoin(cachedMarkets, rawCoin);
  if (marketPriceFromLive({ symbol: rawCoin, market }) !== null) return;

  void queryClient
    .query({
      queryKey: queryKeys.asset.price(rawCoin),
      queryFn: () => getMarketPrice(rawCoin),
      staleTime: PRICE_STALE_MS,
    })
    .catch(() => null);
}

/**
 * Fires the trade page's first requests before React mounts. Other routes prefetch
 * nothing here; every call is deduped by React Query against the hook that mounts
 * a tick later, and nothing is awaited: a slow network must never delay first paint.
 */
export function prefetchCriticalQueries(pathname: string): void {
  const rawCoin = tradeCoinFromPath(pathname);
  if (rawCoin === null) return;

  // The candle stack must stay out of the entry chunk; start its import in parallel.
  const candleModule = import("@/features/trade/hooks/use-candle-history");

  const markets = queryClient
    .query({ queryKey: queryKeys.market.meta(), queryFn: getMarkets, staleTime: "static" })
    .catch(() => null);
  void markets
    .then((result) => {
      prefetchPriceIfNeeded(rawCoin, result ?? undefined);
      return result;
    })
    .catch(() => null);

  // Spot shows no annotation panel, so do not spend a request on it.
  const coin = parseSymbol(rawCoin).coin;
  if (coin !== "" && !isSpot(rawCoin)) {
    void queryClient
      .query({
        queryKey: queryKeys.asset.annotation(coin),
        queryFn: async () => (await getTradeAnnotation(coin)).annotation ?? null,
        staleTime: "static",
      })
      .catch(() => null);
  }

  const target = candlePrefetchTarget(rawCoin);
  void queryClient
    .query({
      queryKey: target.queryKey,
      queryFn: async () => {
        const { fetchHistorical } = await candleModule;
        return fetchHistorical(target.symbol, target.interval, target.limit);
      },
      staleTime: "static",
    })
    .catch(() => null);
}

type IdleWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
};

/** Runs after first paint at the first idle window, never inside the load. */
function scheduleIdle(run: () => void): () => void {
  const idleWindow = window as IdleWindow;
  if (typeof idleWindow.requestIdleCallback !== "function") {
    const timer = setTimeout(run, IDLE_TIMEOUT_MS);
    return () => {
      clearTimeout(timer);
    };
  }
  const handle = idleWindow.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS });
  return () => {
    idleWindow.cancelIdleCallback?.(handle);
  };
}

/**
 * Warms the chunk for a link the user is about to follow. The registry is derived
 * from the route records, so a path can never point at a stale chunk.
 */
export function preloadRoute(pathname: string): void {
  void matchRouteRecord(pathname)
    ?.handle.preload()
    .catch(() => null);
}

/** Non-heavy route handles, one per page chunk; heavy routes warm on trade intent only. */
export function lightPreloadHandles(): readonly RouteHandle[] {
  const seen = new Set<RouteHandle["chunk"]>();
  const handles: RouteHandle[] = [];
  for (const { handle } of ROUTES) {
    if (handle.heavy === true || seen.has(handle.chunk)) continue;
    seen.add(handle.chunk);
    handles.push(handle);
  }
  return handles;
}

function preloadLightRoutes(): void {
  for (const handle of lightPreloadHandles()) void handle.preload().catch(() => null);
}

/** Schedules the light route warm after a long quiet beat; returns the cancel. */
export function scheduleLightPreload(): () => void {
  let cancelIdle: (() => void) | undefined;
  const timer = setTimeout(() => {
    cancelIdle = scheduleIdle(preloadLightRoutes);
  }, LIGHT_IDLE_DELAY_MS);
  return () => {
    clearTimeout(timer);
    cancelIdle?.();
  };
}

interface IntentEvent {
  currentTarget: HTMLElement;
}

/**
 * One handler for enter/focus/pointerdown on any link carrying `data-preload-path`.
 * A single closure serves every link, so the shell does not allocate three per item.
 */
export function usePreloadOnIntent(): (event: IntentEvent) => void {
  return useCallback((event: IntentEvent) => {
    const path = event.currentTarget.dataset.preloadPath;
    if (path !== undefined) preloadRoute(path);
  }, []);
}

/**
 * Warms non-heavy route chunks after a long idle beat. Heavy routes wait for
 * link intent; trade data is prefetched only for trade routes.
 */
export function usePreloadRoutes(): void {
  useEffect(() => scheduleLightPreload(), []);
}
