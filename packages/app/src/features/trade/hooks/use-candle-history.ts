import { useQuery } from "@tanstack/react-query";
import type { ChartDataPoint } from "@0xsignal/shared";
import { toAsyncState } from "@/lib/async-state";
import { api } from "@/services/api";
import { getCandleSnapshot } from "@/services/hl-rest-client";
import { queryKeys } from "@/lib/query-keys";
import { resolveHlCoin } from "../lib/hl-market-stream";
import { getIntervalMs, mapToHLInterval, type HLInterval } from "@/core/utils/hyperliquid";

export async function fetchHistorical(symbol: string, interval: HLInterval, limit: number) {
  // Let the failure reject so the chart can tell an upstream outage apart from a
  // genuinely empty window, which resolves to `[]`.
  const backend = () => api.getRecentChartLane({ symbol, interval, limit });
  // The backend window is only the network-failure fallback, so start it lazily:
  // a successful direct load must not issue a competing request.
  let fallback: Promise<ChartDataPoint[]> | null = null;
  const startFallback = () => (fallback ??= backend());
  const coin = await resolveHlCoin(symbol);
  if (coin === null) return (await startFallback()).slice(-limit);

  const endTime = Date.now();
  const candles = await getCandleSnapshot(
    { coin, interval, startTime: endTime - limit * getIntervalMs(interval), endTime },
    startFallback,
  );
  return candles.slice(-limit);
}

export function fetchByRange(
  symbol: string,
  interval: HLInterval,
  startTime: number,
  endTime: number,
): Promise<ChartDataPoint[]> {
  const backend = () => api.getCandles({ symbol, interval, startTime, endTime });
  return resolveHlCoin(symbol).then((coin) =>
    coin === null ? backend() : getCandleSnapshot({ coin, interval, startTime, endTime }, backend),
  );
}

export interface CandleHistoryQueryOptions {
  readonly staleTime?: number;
  readonly refetchInterval?: number;
}

export function useCandleHistory(
  symbol: string,
  interval: HLInterval,
  limit: number = 200,
  enabled: boolean = true,
  options: CandleHistoryQueryOptions = {},
) {
  const hlInterval = mapToHLInterval(interval);
  const requestSymbol = symbol.trim();
  const isEnabled = enabled && requestSymbol !== "";
  const query = useQuery({
    queryKey: queryKeys.market.candles(requestSymbol, hlInterval, limit),
    queryFn: () => fetchHistorical(requestSymbol, hlInterval, limit),
    enabled: isEnabled,
    placeholderData: (previousData, previousQuery) => {
      if (previousData === undefined || previousQuery === undefined) return previousData;
      const prevKey = previousQuery.queryKey;
      return prevKey[2] === requestSymbol && prevKey[3] === hlInterval && prevKey[4] === limit
        ? previousData
        : undefined;
    },
    staleTime: options.staleTime ?? 5 * 60 * 1000, // 5 minutes (historical data is relatively static)
    ...(options.refetchInterval === undefined ? {} : { refetchInterval: options.refetchInterval }),
    gcTime: 15 * 60 * 1000,
  });

  const state = toAsyncState<ChartDataPoint[]>({
    enabled: isEnabled,
    isPending: query.isPending,
    isFetching: query.isFetching,
    isPlaceholderData: query.isPlaceholderData,
    isError: query.isError,
    error: query.error,
    data: query.data,
    isEmpty: (candles) => candles.length === 0,
  });

  return { ...query, state };
}
