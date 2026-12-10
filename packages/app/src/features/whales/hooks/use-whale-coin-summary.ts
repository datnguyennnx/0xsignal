import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { WhaleCoinSummary } from "@0xsignal/shared";

import { queryKeys } from "@/lib/query-keys";
import { getCoinSummary } from "@/services/api/whales";

import { buildWhaleCoinView, emptyWhaleCoinView, type WhaleCoinView } from "../lib/coin-models";

const STALE_TIME_MS = 15_000;
const REFETCH_INTERVAL_MS = 30_000;
const LADDER_ROWS_PER_SIDE = 8;

export interface UseWhaleCoinSummaryOptions {
  coin: string;
  address?: string | undefined;
  markPx?: number | null | undefined;
}

interface WhaleCoinSummaryResult extends WhaleCoinView {
  summary: WhaleCoinSummary | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
}

/** @public */
export function useWhaleCoinSummary({
  coin,
  address,
  markPx,
}: UseWhaleCoinSummaryOptions): WhaleCoinSummaryResult {
  const query = useQuery({
    queryKey: queryKeys.whales.coinSummary(coin, markPx, address),
    queryFn: () =>
      getCoinSummary({
        coin,
        markPx,
        perSide: LADDER_ROWS_PER_SIDE,
        address,
      }),
    enabled: coin.trim() !== "",
    staleTime: STALE_TIME_MS,
    refetchInterval: REFETCH_INTERVAL_MS,
    placeholderData: (previousData, previousQuery) => {
      if (previousData === undefined || previousQuery === undefined) return previousData;
      const key = previousQuery.queryKey;
      return key[2] === coin && key[4] === (address ?? null) ? previousData : undefined;
    },
  });

  const view = useMemo(
    () =>
      query.data === undefined
        ? emptyWhaleCoinView(markPx ?? null)
        : buildWhaleCoinView(query.data, address),
    [query.data, address, markPx],
  );

  return {
    summary: query.data,
    ...view,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  };
}
