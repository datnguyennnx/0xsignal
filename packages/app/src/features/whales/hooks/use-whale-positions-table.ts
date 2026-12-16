import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { WhalePosition, WhalePositionSort } from "@0xsignal/shared";

import { useHyperliquidMeta } from "@/features/trade/hooks/use-hyperliquid-meta";
import type { AsyncState } from "@/lib/async-state";

import {
  DEFAULT_WHALE_FILTERS,
  type WhalePositionFilters,
} from "../components/whale-filter-defaults";
import { normalizeWhaleSymbol, resolveWhaleSymbol } from "../lib/whale-symbol";
import { useWhalePositionsState } from "./use-whale-positions";

const SYMBOL_DEBOUNCE_MS = 250;

const EMPTY_ROWS: readonly WhalePosition[] = [];

export type WhaleSortDirection = "asc" | "desc";

/** The query trails the input by one pause, so typing never fires a request per keystroke. */
function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => {
      clearTimeout(timeout);
    };
  }, [value, delayMs]);
  return debounced;
}

function sortValue(position: WhalePosition, sort: WhalePositionSort): number {
  if (sort === "pnl") return position.unrealizedPnl;
  if (sort === "funding") return position.fundingFee ?? 0;
  return position.notionalUsd;
}

/** Mirrors the server's `coin =`/`side =` filters and `ORDER BY … DESC` so pages stay in one order. */
export function deriveWhalePositionRows(
  positions: readonly WhalePosition[],
  filter: WhalePositionFilters,
  direction: WhaleSortDirection = "desc",
): WhalePosition[] {
  const symbol = normalizeWhaleSymbol(filter.symbol);
  const matches = positions.filter(
    (position) =>
      (symbol === "" || normalizeWhaleSymbol(position.coin) === symbol) &&
      (filter.side === "all" || position.side === filter.side),
  );
  const sign = direction === "asc" ? 1 : -1;
  return matches.toSorted(
    (left, right) => sign * (sortValue(left, filter.sort) - sortValue(right, filter.sort)),
  );
}

function loadedRows(state: AsyncState<WhalePosition[]>): readonly WhalePosition[] {
  if (state.status === "ready") return state.data;
  if (state.status === "loading") return state.stale ?? EMPTY_ROWS;
  return EMPTY_ROWS;
}

export interface WhalePositionsTableModel {
  readonly filters: WhalePositionFilters;
  readonly symbolInput: string;
  readonly knownSymbols: readonly string[];
  readonly symbolUnknown: boolean;
  readonly hasActiveFilters: boolean;
  readonly rows: readonly WhalePosition[];
  readonly state: AsyncState<WhalePosition[]>;
  readonly fetchNextPage: () => Promise<unknown>;
  readonly hasNextPage: boolean;
  readonly isFetchingNextPage: boolean;
  readonly retry: () => void;
  readonly onFiltersChange: (patch: Partial<WhalePositionFilters>) => void;
  readonly onSymbolChange: (value: string) => void;
  readonly onSymbolSubmit: () => void;
  readonly clearFilters: () => void;
}

export function useWhalePositionsTable(): WhalePositionsTableModel {
  const [filters, setFilters] = useState<WhalePositionFilters>(DEFAULT_WHALE_FILTERS);
  const [symbolInput, setSymbolInput] = useState(DEFAULT_WHALE_FILTERS.symbol);
  const [symbolSubmitted, setSymbolSubmitted] = useState(false);
  const debouncedSymbol = useDebouncedValue(symbolInput, SYMBOL_DEBOUNCE_MS);
  const { meta } = useHyperliquidMeta();

  const knownSymbols = useMemo(() => {
    const symbols = new Set<string>();
    for (const market of meta ?? []) {
      if (market.coin !== "") symbols.add(market.coin);
      if (market.rawCoin !== "") symbols.add(market.rawCoin);
    }
    return [...symbols].toSorted((a, b) => a.localeCompare(b));
  }, [meta]);

  const knownSymbolSet = useMemo(
    () => new Set(knownSymbols.map((symbol) => normalizeWhaleSymbol(symbol))),
    [knownSymbols],
  );
  const typedSymbol = normalizeWhaleSymbol(symbolInput);
  const symbolUnknown =
    typedSymbol !== "" && knownSymbols.length > 0 && !knownSymbolSet.has(typedSymbol);

  // An unknown value issues no query until the user submits it; then the server decides.
  const querySymbol =
    normalizeWhaleSymbol(debouncedSymbol) === "" || (symbolUnknown && !symbolSubmitted)
      ? undefined
      : resolveWhaleSymbol(debouncedSymbol, knownSymbols);

  const query = useMemo(
    () => ({
      symbol: querySymbol === "" ? undefined : querySymbol,
      side: filters.side === "all" ? undefined : filters.side,
      sort: filters.sort,
    }),
    [querySymbol, filters.side, filters.sort],
  );

  const hasActiveFilters = query.symbol !== undefined || filters.side !== "all";
  const { state, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useWhalePositionsState(
    query,
    hasActiveFilters,
  );

  const sourceRows = loadedRows(state);
  const symbol = query.symbol ?? "";
  const rows = useMemo(
    () =>
      deriveWhalePositionRows(sourceRows, {
        symbol,
        side: filters.side,
        sort: filters.sort,
      }),
    [sourceRows, symbol, filters.side, filters.sort],
  );

  const onFiltersChange = useCallback((patch: Partial<WhalePositionFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const onSymbolChange = useCallback((value: string) => {
    setSymbolInput(value);
    setSymbolSubmitted(false);
  }, []);

  const onSymbolSubmit = useCallback(() => {
    setSymbolSubmitted(true);
  }, []);

  const clearFilters = useCallback(() => {
    setFilters(DEFAULT_WHALE_FILTERS);
    setSymbolInput(DEFAULT_WHALE_FILTERS.symbol);
  }, []);

  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);

  return {
    filters,
    symbolInput,
    knownSymbols,
    symbolUnknown,
    hasActiveFilters,
    rows,
    state,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    retry,
    onFiltersChange,
    onSymbolChange,
    onSymbolSubmit,
    clearFilters,
  };
}

export function useWhalePositionsSentinel(
  active: boolean,
  hasNextPage: boolean,
  isFetchingNextPage: boolean,
  fetchNextPage: () => Promise<unknown>,
): RefObject<HTMLDivElement | null> {
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (sentinel === null || !active) return () => {};

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (!hasNextPage || isFetchingNextPage) return;
        void fetchNextPage();
      },
      { root: sentinel.parentElement, rootMargin: "200px 0px" },
    );
    observer.observe(sentinel);
    return () => {
      observer.disconnect();
    };
  }, [active, hasNextPage, isFetchingNextPage, fetchNextPage]);

  return sentinelRef;
}
