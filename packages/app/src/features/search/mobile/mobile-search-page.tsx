import { memo, useEffect, useMemo } from "react";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { MobileBackHeader } from "@/components/mobile/mobile-back-header";
import { MarketPickerRow } from "@/features/asset-detail/mobile/market-picker/market-picker-row";
import {
  MarketPickerSkeleton,
  MarketRowShowMore,
  useRowWindow,
} from "@/features/asset-detail/mobile/market-picker/market-picker-list";
import { SearchPageRow, SearchRow, SearchSection } from "@/features/search/search-section";
import { useSearchData } from "@/features/search/use-search-data";
import type { MarketRowData } from "@/features/trade/lib/market-row-data";
import { useMobileChrome } from "@/layouts/mobile/mobile-shell";
import { useStoredMidPrice } from "@/stores/use-market-data-store";

import { MobileSearchBar } from "./mobile-search-bar";

const PAGE_CLASS =
  "-mx-[var(--app-page-pad)] -mt-[max(0.75rem,env(safe-area-inset-top))] flex min-w-0 flex-col";
const HEADER_CLASS =
  "h-auto min-h-14 px-(--app-page-pad) pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-1";

export interface LiveMarketRowProps {
  readonly row: MarketRowData;
  readonly starred: boolean;
  readonly onSelect: (asset: { rawCoin: string }) => void;
  readonly onToggleStar: (key: string) => void;
}

export const LiveMarketRow = memo(function LiveMarketRow({
  row,
  starred,
  onSelect,
  onToggleStar,
}: LiveMarketRowProps) {
  const mid = useStoredMidPrice(row.midKey);
  const liveRow = useMemo(() => {
    if (mid === undefined || !Number.isFinite(mid) || mid <= 0) return row;
    const changePct =
      row.prevDayPx > 0 ? ((mid - row.prevDayPx) / row.prevDayPx) * 100 : row.changePct;
    return { ...row, markPx: mid, changePct };
  }, [row, mid]);

  return (
    <MarketPickerRow
      row={liveRow}
      active={false}
      starred={starred}
      onSelect={onSelect}
      onToggleStar={onToggleStar}
    />
  );
});

export function MobileSearchPage() {
  const search = useSearchData();
  const { setHidden } = useMobileChrome();
  const marketWindow = useRowWindow(search.markets.length, search.deferredQuery);
  const visibleMarkets = useMemo(
    () => search.markets.slice(0, marketWindow.limit),
    [search.markets, marketWindow.limit],
  );

  useEffect(() => {
    setHidden(true);
    return () => {
      setHidden(false);
    };
  }, [setHidden]);

  return (
    <div data-mobile-search-page="" className={PAGE_CLASS}>
      <MobileBackHeader
        title="Search"
        onBack={search.goBack}
        back="plain"
        sticky={false}
        className={HEADER_CLASS}
      />

      <div data-mobile-search-results="" className="flex min-w-0 flex-col pb-(--mobile-scroll-pad)">
        {search.isError ? (
          <div className="flex items-center justify-center px-(--app-page-pad) py-8">
            <ErrorState title="Unable to load markets" retryAction={search.refetchMarkets} />
          </div>
        ) : search.isLoading ? (
          <MarketPickerSkeleton />
        ) : search.hasResults ? (
          <div
            data-search-sections=""
            className="flex min-w-0 flex-col gap-(--space-4) px-(--app-page-pad) pt-(--space-2)"
          >
            {search.pages.length > 0 && (
              <SearchSection sectionId="pages" label="Pages">
                {search.pages.map((page) => (
                  <SearchRow key={page.id}>
                    <SearchPageRow
                      page={page}
                      onSelect={search.selectPage}
                      onWarm={search.warmPage}
                    />
                  </SearchRow>
                ))}
              </SearchSection>
            )}

            {search.markets.length > 0 && (
              <SearchSection sectionId="markets" label="Markets">
                {visibleMarkets.map((row) => (
                  <SearchRow key={row.key}>
                    <LiveMarketRow
                      row={row}
                      starred={search.starredKeys.has(row.key)}
                      onSelect={search.selectMarket}
                      onToggleStar={search.toggleStar}
                    />
                  </SearchRow>
                ))}
                {marketWindow.hasMore && (
                  <MarketRowShowMore
                    remaining={marketWindow.remaining}
                    onShowMore={marketWindow.showMore}
                  />
                )}
              </SearchSection>
            )}
          </div>
        ) : (
          <EmptyState
            title="No results"
            description={search.query === "" ? "Nothing to show yet." : "Try a different search."}
          />
        )}
      </div>

      <MobileSearchBar
        query={search.query}
        onQueryChange={search.setQuery}
        onClear={search.clearQuery}
      />
    </div>
  );
}
