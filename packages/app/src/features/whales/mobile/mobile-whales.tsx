import type { JSX } from "react";

import { useOpenCoin } from "@/components/app-side-panel-context";
import { Region } from "@/components/region";
import { Button } from "@/components/ui/button";

import {
  useWhalePositionsSentinel,
  useWhalePositionsTable,
} from "../hooks/use-whale-positions-table";
import { MobileWhaleFilters } from "./mobile-whale-filters";
import {
  MobileWhalePositionList,
  MobileWhalePositionsSkeleton,
} from "./mobile-whale-position-list";

const SECTION_LABEL =
  "type-label font-medium uppercase tracking-(--tracking-label) text-muted-foreground";

interface MobileWhalePositionsProps {
  onSelectWallet: (address: string) => void;
}

export function MobileWhalePositions({ onSelectWallet }: MobileWhalePositionsProps): JSX.Element {
  const table = useWhalePositionsTable();
  const openCoin = useOpenCoin();
  const sentinelRef = useWhalePositionsSentinel(
    table.state.status === "ready",
    table.hasNextPage,
    table.isFetchingNextPage,
    table.fetchNextPage,
  );

  const empty = table.hasActiveFilters
    ? {
        title: "No matching positions",
        description: "No positions match the current filters.",
        action: (
          <Button variant="outline" className="hit-area" onClick={table.clearFilters}>
            Clear filters
          </Button>
        ),
      }
    : {
        title: "No whale positions",
        description: "Positions will appear here once whale activity is detected.",
      };

  return (
    <div data-mobile-whales className="flex min-h-0 flex-1 flex-col [--press-scale:0.96]">
      <div
        data-mobile-whale-list
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain pb-6 scroll-pb-6"
      >
        <header className="flex shrink-0 flex-wrap items-baseline justify-between gap-inline">
          <h2 className={SECTION_LABEL}>Whale positions</h2>
          {table.state.status === "ready" && (
            <p data-mobile-whales-count className="type-label tabular-nums text-muted-foreground">
              {table.rows.length} shown
            </p>
          )}
        </header>

        <MobileWhaleFilters
          filters={table.filters}
          onChange={table.onFiltersChange}
          symbolInput={table.symbolInput}
          onSymbolChange={table.onSymbolChange}
          onSymbolSubmit={table.onSymbolSubmit}
          symbolUnknown={table.symbolUnknown}
        />

        <Region
          state={table.state}
          label="Whale positions"
          className="flex shrink-0 flex-col"
          skeleton={<MobileWhalePositionsSkeleton />}
          empty={empty}
          error={{
            title: "Unable to load whale positions",
            retry: table.retry,
          }}
        >
          {() => (
            <MobileWhalePositionList
              rows={table.rows}
              onSelectWallet={onSelectWallet}
              onOpenCoin={openCoin}
            />
          )}
        </Region>

        {table.isFetchingNextPage && (
          <output className="text-center type-label text-muted-foreground">Loading more…</output>
        )}

        <div ref={sentinelRef} aria-hidden="true" className="h-px w-full shrink-0" />
      </div>

      <span aria-live="polite" className="sr-only">
        {table.isFetchingNextPage
          ? "Loading more…"
          : table.state.status === "ready" && !table.hasNextPage
            ? "All positions loaded"
            : ""}
      </span>
    </div>
  );
}
