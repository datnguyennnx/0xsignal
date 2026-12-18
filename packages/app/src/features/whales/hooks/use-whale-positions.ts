import { useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { WhalePositionsQuery } from "@0xsignal/shared";

import { queryKeys } from "@/lib/query-keys";
import { getPositions } from "@/services/api/whales";

import { selectWhalePositionsState, whalePositionsRefetchInterval } from "../lib/coin-models";

const MAX_WHALE_POSITION_PAGES = 4;

function whalePositionsQueryOptions(query: WhalePositionsQuery = {}) {
  return {
    queryKey: queryKeys.whales.positions(query),
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      getPositions(pageParam === null ? query : { ...query, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage: Awaited<ReturnType<typeof getPositions>>) =>
      lastPage.nextCursor ?? null,
    maxPages: MAX_WHALE_POSITION_PAGES,
    refetchInterval: whalePositionsRefetchInterval,
  };
}

function useWhalePositions(query: WhalePositionsQuery = {}) {
  return useInfiniteQuery(whalePositionsQueryOptions(query));
}

export function useWhalePositionsState(query: WhalePositionsQuery = {}, hasActiveFilters = false) {
  const positionsQuery = useWhalePositions(query);
  const pages = positionsQuery.data?.pages;
  const { isLoading, isFetchingNextPage, isError } = positionsQuery;
  const state = useMemo(
    () =>
      selectWhalePositionsState({
        data: pages,
        isLoading,
        isFetchingNextPage,
        isError,
        hasActiveFilters,
      }),
    [pages, isLoading, isFetchingNextPage, isError, hasActiveFilters],
  );

  return { ...positionsQuery, state };
}
