import { useQuery } from "@tanstack/react-query";
import type { WhalePosition } from "@0xsignal/shared";

import { queryKeys } from "@/lib/query-keys";
import { getCoinPositions } from "@/services/api/whales";

const NO_ROWS: readonly WhalePosition[] = [];

export function useCoinMarket(coin: string) {
  const query = useQuery({
    queryKey: queryKeys.whales.coin(coin),
    queryFn: () => getCoinPositions(coin),
    enabled: coin !== "",
  });

  const rows = query.data?.positions ?? NO_ROWS;

  return { ...query, rows };
}
