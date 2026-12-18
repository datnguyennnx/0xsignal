import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { AggregatedMarket } from "@0xsignal/shared";
import { isSpot } from "@/core/utils/instrument";
import { useLiveAssetCtx } from "@/features/trade/hooks/use-live-asset-ctx";
import { api, type MarketPrice } from "@/services/api";
import { findMarketByCoin, getMarkets, marketPriceFromLive } from "@/services/api/market";
import { isPageHidden } from "@/lib/page-visibility";
import { queryKeys } from "@/lib/query-keys";
import { toAsyncState } from "@/lib/async-state";

/** Keep the header quote moving without waiting for the 60s stale window. */
const ASSET_PRICE_REFRESH_MS = 20_000;

/** Live quotes and hidden tabs stop ticker polling; otherwise refresh on the quote cadence. */
export function assetPriceRefetchInterval(live = false): number | false {
  return !live && !isPageHidden() ? ASSET_PRICE_REFRESH_MS : false;
}

export function useAssetPrice(rawCoin: string) {
  const spot = isSpot(rawCoin);
  const liveCtx = useLiveAssetCtx(spot ? "" : rawCoin);
  const marketsQuery = useQuery<AggregatedMarket[]>({
    queryKey: queryKeys.market.meta(),
    queryFn: getMarkets,
    enabled: false,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
  const markets = marketsQuery.data;

  const livePrice = useMemo(
    () =>
      marketPriceFromLive({
        symbol: rawCoin,
        ctx: spot ? undefined : liveCtx,
        market: findMarketByCoin(markets, rawCoin),
      }),
    [rawCoin, spot, liveCtx, markets],
  );

  const live = livePrice !== null;
  const marketsLoading = marketsQuery.isFetching && markets === undefined;
  const query = useQuery({
    queryKey: queryKeys.asset.price(rawCoin),
    queryFn: () => api.getMarketPrice(rawCoin),
    enabled: rawCoin !== "" && !live && !marketsLoading,
    staleTime: 60 * 1000,
    refetchInterval: () => assetPriceRefetchInterval(live),
    refetchOnMount: true,
    retry: 1,
    // Keep the previous quote only for the same coin: carrying another coin's
    // price into the new key would label its numbers with the new ticker.
    placeholderData: (previousData, previousQuery) => {
      if (previousData === undefined || previousQuery === undefined) return previousData;
      return previousQuery.queryKey[2] === rawCoin ? previousData : undefined;
    },
  });

  const data = livePrice ?? query.data;
  const queryError = livePrice === null ? query.error : null;

  // A failed refetch keeps the previous quote on screen (`ready`); only a first
  // load with no data becomes `error`.
  const state = toAsyncState<MarketPrice>({
    enabled: rawCoin !== "",
    isPending: livePrice === null && query.isPending,
    isFetching: livePrice === null && query.isFetching,
    isPlaceholderData: livePrice === null && query.isPlaceholderData,
    isError: livePrice === null && query.isError,
    error: queryError,
    data,
  });

  return { ...query, data, error: queryError, state };
}
