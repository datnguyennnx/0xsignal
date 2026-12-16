import { startTransition, useCallback, useDeferredValue, useMemo, useState } from "react";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import {
  MOBILE_SCROLL_PAD_LEGACY_CLASS,
  MobilePageFrame,
} from "@/components/mobile/mobile-page-frame";
import { useTradeList } from "@/features/trade/hooks/use-trade-list";
import { buildMarketRows, selectMarketRows } from "@/features/trade/lib/market-row-data";
import type { CategoryTab } from "@/features/trade/utils/trade-dropdown";

import { MarketCategoryTabs } from "./market-picker/market-category-tabs";
import { MarketPickerList, MarketPickerSkeleton } from "./market-picker/market-picker-list";
import { MarketPickerSearch } from "./market-picker/market-picker-search";
import { availableMarketCategories } from "./market-picker/market-picker-categories";
import { DEFAULT_MARKET_SORT, type MarketSort } from "./market-picker/market-picker-sort";
import { MarketSortControl } from "./market-picker/market-sort-control";

interface MobileMarketPickerPageProps {
  readonly currentSymbol: string;
  readonly onBack: () => void;
  readonly onSelect: (asset: { rawCoin: string }) => void;
}

const DEFAULT_CATEGORY: CategoryTab = "all";

export function MobileMarketPickerPage({
  currentSymbol,
  onBack,
  onSelect,
}: MobileMarketPickerPageProps) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [category, setCategory] = useState<CategoryTab>(DEFAULT_CATEGORY);
  const [sort, setSort] = useState<MarketSort>(DEFAULT_MARKET_SORT);
  const [starredKeys, setStarredKeys] = useState<ReadonlySet<string>>(() => new Set());
  const { data, state, refetch } = useTradeList(true);

  const marketRows = useMemo(() => buildMarketRows(data?.assets ?? []), [data]);
  const categories = useMemo(() => availableMarketCategories(marketRows.rows), [marketRows]);
  const rows = useMemo(
    () => selectMarketRows(marketRows, category, deferredQuery, sort.by, sort.desc),
    [marketRows, category, deferredQuery, sort.by, sort.desc],
  );
  const activeCoin = useMemo(() => currentSymbol.toLowerCase(), [currentSymbol]);
  const isLoading = state.status === "loading" || state.status === "idle";

  const handleCategoryChange = useCallback((next: CategoryTab): void => {
    startTransition(() => {
      setCategory(next);
    });
  }, []);

  const handleSortChange = useCallback((next: MarketSort): void => {
    startTransition(() => {
      setSort(next);
    });
  }, []);

  const clearQuery = useCallback(() => {
    setQuery("");
  }, []);

  const refetchMarkets = useCallback(() => {
    void refetch();
  }, [refetch]);

  const toggleStar = useCallback((key: string) => {
    setStarredKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }, []);

  return (
    <MobilePageFrame
      title="Select market"
      onBack={onBack}
      className="pt-[env(safe-area-inset-top,0px)]"
      bodyClassName={MOBILE_SCROLL_PAD_LEGACY_CLASS}
      rootData={{ "data-mobile-market-picker-page": "" }}
      bodyData={{ "data-market-picker-scroll": "" }}
    >
      <div
        data-market-picker-controls=""
        className="sticky top-0 z-(--z-bar) flex flex-col gap-2 px-(--app-page-pad) pt-1 pb-2"
      >
        <MarketPickerSearch query={query} onQueryChange={setQuery} onClear={clearQuery} />
        <div className="flex min-w-0 items-center gap-2">
          <MarketCategoryTabs
            categories={categories}
            category={category}
            onCategoryChange={handleCategoryChange}
          />
          <MarketSortControl sort={sort} onSortChange={handleSortChange} />
        </div>
      </div>

      {state.status === "error" ? (
        <div className="flex min-h-[clamp(12rem,40dvh,18rem)] items-center justify-center px-(--app-page-pad)">
          <ErrorState title="Unable to load markets" retryAction={refetchMarkets} />
        </div>
      ) : isLoading ? (
        <MarketPickerSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState
          title={query === "" ? "No markets found" : "No results"}
          description={
            query === ""
              ? "No markets are available in this category."
              : "Try a different search or filter."
          }
        />
      ) : (
        <MarketPickerList
          rows={rows}
          activeCoin={activeCoin}
          starredKeys={starredKeys}
          resetKey={`${category}|${deferredQuery}|${sort.by}|${sort.desc}`}
          onSelect={onSelect}
          onToggleStar={toggleStar}
        />
      )}
    </MobilePageFrame>
  );
}
