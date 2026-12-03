import { useCallback, useMemo, useState } from "react";
import type { HistoricalOrderEntry, UserFill } from "@0xsignal/shared";

import {
  useWhaleFills,
  useWhaleHistoricalOrders,
} from "@/features/portfolio/hooks/use-portfolio-data";

import { coinKey } from "../lib/coin-identity";
import { assignOrderRowKeys, filterOrdersForCurrentSide, type EntrySide } from "../lib/entry-proof";

const PAGE_SIZE = 20;
const LOAD_MORE_ROOT_MARGIN = "200px 0px";

type FooterRef = (node: HTMLDivElement | null) => () => void;

interface VisibleRows {
  scope: string;
  orders: number;
  fills: number;
}

interface WhaleHistoryWindowOptions {
  coin: string;
  readOnlyAddress: string | undefined;
  currentSide: EntrySide | null;
}

interface WhaleHistoryWindow {
  orders: HistoricalOrderEntry[];
  fills: UserFill[];
  visibleOrders: HistoricalOrderEntry[];
  visibleFills: UserFill[];
  ordersLoading: boolean;
  ordersError: boolean;
  fillsLoading: boolean;
  fillsError: boolean;
  ordersEmpty: boolean;
  fillsEmpty: boolean;
  ordersComplete: boolean;
  fillsComplete: boolean;
  focusCurrentSide: boolean;
  setFocusCurrentSide: (focus: boolean) => void;
  refetchOrders: () => void;
  refetchFills: () => void;
  observeOrdersFooter: FooterRef;
  observeFillsFooter: FooterRef;
}

function visibilityScope(coinFilter: string, readOnlyAddress: string | undefined): string {
  return `${coinFilter}|${readOnlyAddress ?? ""}`;
}

function nextVisibleCount(current: number, total: number): number {
  return Math.min(total, current + PAGE_SIZE);
}

function ordersForCoin(
  orders: readonly HistoricalOrderEntry[],
  coinFilter: string,
): HistoricalOrderEntry[] {
  return orders.filter((entry) => coinKey(entry.order.coin) === coinFilter);
}

function fillsForCoin(fills: readonly UserFill[], coinFilter: string): UserFill[] {
  return fills.filter((fill) => coinKey(fill.coin) === coinFilter);
}

/**
 * The API can return one order more than once. `assignOrderRowKeys` gives
 * identical payloads the same key, so the first occurrence wins and no
 * duplicate order reaches the table's React key list.
 */
function dedupeOrders(orders: readonly HistoricalOrderEntry[]): HistoricalOrderEntry[] {
  const keys = assignOrderRowKeys(orders);
  const seen = new Set<string>();
  const unique: HistoricalOrderEntry[] = [];

  orders.forEach((entry, index) => {
    const key = keys[index];
    if (key === undefined || seen.has(key)) return;
    seen.add(key);
    unique.push(entry);
  });

  return unique;
}

function useLoadMoreObserver(loadMore: () => void): FooterRef {
  return useCallback(
    (node: HTMLDivElement | null) => {
      if (node === null) return () => {};
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) loadMore();
        },
        { root: node.parentElement, rootMargin: LOAD_MORE_ROOT_MARGIN },
      );
      observer.observe(node);
      return () => {
        observer.disconnect();
      };
    },
    [loadMore],
  );
}

export function useWhaleHistoryWindow({
  coin,
  readOnlyAddress,
  currentSide,
}: WhaleHistoryWindowOptions): WhaleHistoryWindow {
  const coinFilter = coinKey(coin);
  const ordersQuery = useWhaleHistoricalOrders(readOnlyAddress);
  const fillsQuery = useWhaleFills(readOnlyAddress);

  const [focusCurrentSide, setFocusCurrentSide] = useState(true);

  const orders = useMemo(() => {
    const coinOrders = ordersForCoin(ordersQuery.data ?? [], coinFilter);
    return dedupeOrders(filterOrdersForCurrentSide(coinOrders, currentSide, focusCurrentSide));
  }, [ordersQuery.data, coinFilter, currentSide, focusCurrentSide]);
  const fills = useMemo(
    () => fillsForCoin(fillsQuery.data ?? [], coinFilter),
    [fillsQuery.data, coinFilter],
  );

  const scope = visibilityScope(coinFilter, readOnlyAddress);
  const [visible, setVisible] = useState<VisibleRows>({
    scope,
    orders: PAGE_SIZE,
    fills: PAGE_SIZE,
  });

  // A coin or wallet switch reuses this mounted tree; depth stored for another
  // scope must not leak into the new arrays before the first append re-keys it.
  const visibleOrders = visible.scope === scope ? visible.orders : PAGE_SIZE;
  const visibleFills = visible.scope === scope ? visible.fills : PAGE_SIZE;

  const loadMoreOrders = useCallback(() => {
    setVisible((current) => {
      const counts =
        current.scope === scope ? current : { scope, orders: PAGE_SIZE, fills: PAGE_SIZE };
      return { ...counts, orders: nextVisibleCount(counts.orders, orders.length) };
    });
  }, [scope, orders.length]);

  const loadMoreFills = useCallback(() => {
    setVisible((current) => {
      const counts =
        current.scope === scope ? current : { scope, orders: PAGE_SIZE, fills: PAGE_SIZE };
      return { ...counts, fills: nextVisibleCount(counts.fills, fills.length) };
    });
  }, [scope, fills.length]);

  const visibleOrderRows = useMemo(() => orders.slice(0, visibleOrders), [orders, visibleOrders]);
  const visibleFillRows = useMemo(() => fills.slice(0, visibleFills), [fills, visibleFills]);
  const observeOrdersFooter = useLoadMoreObserver(loadMoreOrders);
  const observeFillsFooter = useLoadMoreObserver(loadMoreFills);

  return {
    orders,
    fills,
    visibleOrders: visibleOrderRows,
    visibleFills: visibleFillRows,
    ordersLoading: ordersQuery.isLoading,
    ordersError: ordersQuery.isError,
    fillsLoading: fillsQuery.isLoading,
    fillsError: fillsQuery.isError,
    ordersEmpty: !ordersQuery.isLoading && !ordersQuery.isError && orders.length === 0,
    fillsEmpty: !fillsQuery.isLoading && !fillsQuery.isError && fills.length === 0,
    ordersComplete: visibleOrders >= orders.length,
    fillsComplete: visibleFills >= fills.length,
    focusCurrentSide,
    setFocusCurrentSide,
    refetchOrders: () => {
      void ordersQuery.refetch();
    },
    refetchFills: () => {
      void fillsQuery.refetch();
    },
    observeOrdersFooter,
    observeFillsFooter,
  };
}
