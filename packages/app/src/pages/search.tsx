import { Search, X } from "lucide-react";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { PageShell } from "@/components/page-shell";
import { Input } from "@/components/ui/input";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { LiveMarketRow, MobileSearchPage } from "@/features/search/mobile/mobile-search-page";
import { SearchPageRow, SearchRow, SearchSection } from "@/features/search/search-section";
import { useSearchData } from "@/features/search/use-search-data";
import { useFormFactor } from "@/lib/form-factor";

const SEARCH_SKELETON_SECTIONS = 2;
const SEARCH_SKELETON_ROWS = 3;
const SEARCH_SKELETON_SECTION_CLASS = "flex min-w-0 flex-col gap-(--space-2)";
const SEARCH_SKELETON_HEADING_CLASS = "px-(--space-3)";
const SEARCH_SKELETON_CARD_CLASS =
  "flex min-w-0 flex-col overflow-hidden rounded-(--radius-panel) bg-(--surface-elevated)";
const SEARCH_SKELETON_ROW_CLASS =
  "relative flex min-h-(--nav-slot-h) min-w-0 items-center gap-3 px-(--space-3) py-(--space-2) after:pointer-events-none after:absolute after:inset-x-(--space-3) after:bottom-0 after:h-px after:bg-(--border-subtle) last:after:hidden";

function DesktopSearchSkeleton() {
  return (
    <div data-search-skeleton="" className="flex min-w-0 flex-col gap-(--space-4)">
      <output aria-live="polite" aria-busy="true" className="sr-only">
        Loading markets…
      </output>
      {Array.from({ length: SEARCH_SKELETON_SECTIONS }, (_, sectionIndex) => (
        <section key={sectionIndex} aria-hidden="true" className={SEARCH_SKELETON_SECTION_CLASS}>
          <div className={SEARCH_SKELETON_HEADING_CLASS}>
            <SkeletonText className="w-16 type-label" />
          </div>
          <div data-search-card="" className={SEARCH_SKELETON_CARD_CLASS}>
            {Array.from({ length: SEARCH_SKELETON_ROWS }, (_row, rowIndex) => (
              <div key={rowIndex} data-search-skeleton-row="" className={SEARCH_SKELETON_ROW_CLASS}>
                <Skeleton className="size-(--icon-btn) shrink-0 rounded-full" />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <SkeletonText className="w-1/3 type-control" />
                  <SkeletonText className="w-1/2 type-label" />
                </div>
                <SkeletonText className="w-10 shrink-0 type-label" />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function DesktopSearchView() {
  const search = useSearchData();

  return (
    <div data-desktop-search="" className="flex min-w-0 flex-col gap-4">
      <div className="relative flex min-w-0 max-w-(--measure-form) items-center">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 size-icon text-muted-foreground"
          strokeWidth={1.75}
        />
        <Input
          type="search"
          value={search.query}
          autoComplete="off"
          aria-label="Search markets and pages"
          placeholder="Search markets and pages"
          onChange={(event) => {
            search.setQuery(event.target.value);
          }}
          className="min-w-0 pr-10 pl-9"
        />
        {search.query !== "" && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={search.clearQuery}
            className="focus-ring press absolute right-1 top-1/2 flex size-(--control-h-sm) -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground"
          >
            <X aria-hidden="true" className="size-icon" strokeWidth={1.75} />
          </button>
        )}
      </div>

      <div data-desktop-search-results="" className="flex min-w-0 flex-col">
        {search.isError ? (
          <ErrorState title="Unable to load markets" retryAction={search.refetchMarkets} />
        ) : search.isLoading ? (
          <DesktopSearchSkeleton />
        ) : search.hasResults ? (
          <div data-search-sections="" className="flex min-w-0 flex-col gap-(--space-4)">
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
                {search.markets.map((row) => (
                  <SearchRow key={row.key}>
                    <LiveMarketRow
                      row={row}
                      starred={search.starredKeys.has(row.key)}
                      onSelect={search.selectMarket}
                      onToggleStar={search.toggleStar}
                    />
                  </SearchRow>
                ))}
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
    </div>
  );
}

export function SearchPage() {
  const formFactor = useFormFactor();
  if (formFactor !== "expanded") return <MobileSearchPage />;

  return (
    <PageShell title="Search" variant="flow">
      <DesktopSearchView />
    </PageShell>
  );
}
