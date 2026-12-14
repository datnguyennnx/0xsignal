import { useMemo, type ReactNode } from "react";
import type { UserFill } from "@0xsignal/shared";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";

import { DirDisplay, FieldRow, resolveRowStatus } from "../components/shared-table-components";
import { prepareFillRows } from "../lib/order-history-rows";

const LIST_CLASS = "flex w-full min-w-0 flex-col divide-y divide-border/30";
const CARD_CLASS = "flex min-w-0 flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0";
const HEADER_CLASS = "flex min-w-0 items-baseline justify-between gap-inline";
const META_CLASS = "type-label tabular-nums text-muted-foreground";
const PRIMARY_GROUP_CLASS = "flex flex-col";
const SECONDARY_GROUP_CLASS = "mt-0.5 flex flex-col border-t border-border/30 pt-0.5";
const PRIMARY_VALUE_CLASS = "type-data tabular-nums font-medium";
const MUTED_VALUE_CLASS = "type-data tabular-nums text-muted-foreground";

/** The pager the list renders: the desktop tab hands the same `usePagination` slice to `Pagination`. */
export interface MobileTradeHistoryPager {
  readonly currentPage: number;
  readonly totalPages: number;
  readonly totalItems: number;
  readonly pageSize: number;
  readonly onPageChange: (page: number) => void;
  readonly onPageSizeChange: (size: number) => void;
}

interface MobileTradeHistoryListProps {
  fills: readonly UserFill[] | undefined;
  isLoading: boolean;
  isError?: boolean | undefined;
  onRetry?: (() => void) | undefined;
  pager: MobileTradeHistoryPager;
}

type FillRow = ReturnType<typeof prepareFillRows>[number];

function pnlTone(pnl: number | null): string {
  if (pnl === null) return "text-muted-foreground";
  return pnl >= 0 ? "text-gain" : "text-loss";
}

function MobileTradeHistoryCard({ row }: { row: FillRow }) {
  return (
    <article data-mobile-trade-history-row="" className={CARD_CLASS}>
      <header className={HEADER_CLASS}>
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="truncate type-control font-medium text-foreground">{row.coin}</span>
          <DirDisplay dir={row.dir} />
        </span>
        <span className={META_CLASS}>{row.time}</span>
      </header>

      <div className={PRIMARY_GROUP_CLASS}>
        <FieldRow label="Size" value={row.size} valueClassName={PRIMARY_VALUE_CLASS} />
        <FieldRow
          label="Closed PNL"
          value={<span className={pnlTone(row.pnl)}>{row.pnlText}</span>}
          valueClassName={PRIMARY_VALUE_CLASS}
        />
      </div>

      <div className={SECONDARY_GROUP_CLASS}>
        <FieldRow label="Price" value={row.price} valueClassName={MUTED_VALUE_CLASS} />
        <FieldRow label="Trade Value" value={row.value} valueClassName={MUTED_VALUE_CLASS} />
        <FieldRow label="Fee" value={row.fee} valueClassName={MUTED_VALUE_CLASS} />
      </div>
    </article>
  );
}

function MobileTradeHistorySkeletons() {
  return (
    <div className={LIST_CLASS}>
      <output aria-live="polite" aria-busy="true" className="sr-only">
        Loading data
      </output>
      {[0, 1].map((row) => (
        <div key={row} className={CARD_CLASS} aria-hidden="true">
          <div className="flex items-center justify-between gap-inline">
            <Skeleton className="h-[1em] w-16" />
            <Skeleton className="h-[0.75em] w-24" />
          </div>
          <Skeleton className="h-[0.75em] w-full" />
          <Skeleton className="h-[0.75em] w-2/3" />
        </div>
      ))}
    </div>
  );
}

/** Fills as a single 360px-wide column: essentials first, price/value/fee demoted behind hairlines. */
export function MobileTradeHistoryList({
  fills,
  isLoading,
  isError = false,
  onRetry,
  pager,
}: MobileTradeHistoryListProps) {
  const rows = useMemo(() => prepareFillRows(fills), [fills]);
  const state = resolveRowStatus({ isLoading, isError, rowCount: rows.length });

  let body: ReactNode;
  if (state === "loading") {
    body = <MobileTradeHistorySkeletons />;
  } else if (state === "error") {
    body = (
      <ErrorState
        title="Couldn't load trade history"
        description="The fills request failed. Check your connection and try again."
        retryAction={onRetry}
        size="sm"
        className="py-4"
      />
    );
  } else if (state === "empty") {
    body = (
      <EmptyState title="No trades yet — your fills will appear here" className="min-h-0 py-4" />
    );
  } else {
    body = (
      <div className={LIST_CLASS}>
        {rows.map((row) => (
          <MobileTradeHistoryCard key={row.key} row={row} />
        ))}
      </div>
    );
  }

  return (
    <section
      aria-label="Trade History"
      data-mobile-trade-history=""
      className="flex w-full min-w-0 flex-col gap-1"
    >
      {body}
      <Pagination
        currentPage={pager.currentPage}
        totalPages={pager.totalPages}
        totalItems={pager.totalItems}
        pageSize={pager.pageSize}
        onPageChange={pager.onPageChange}
        onPageSizeChange={pager.onPageSizeChange}
      />
    </section>
  );
}
