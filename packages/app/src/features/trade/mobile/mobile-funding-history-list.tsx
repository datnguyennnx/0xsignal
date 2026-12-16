import type { UserFundingEntry } from "@0xsignal/shared";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatCompactUsd,
  formatFundingPercent,
  formatSignedUsd,
  formatSize,
} from "@/core/utils/formatters";
import { useWhaleFunding } from "@/features/portfolio/hooks/use-portfolio-data";
import { usePagination } from "@/hooks/use-pagination";
import { useUserFunding } from "@/hooks/use-user-funding";

import { FieldRow, PosDirLabel, resolveRowStatus } from "../components/shared-table-components";
import { formatTime } from "../utils/shared-table-utils";
import { LIST_SKELETON_RESERVE_CLASS } from "./account-parts";

const PAGE_SIZE = 20;
const LIST_CLASS = "flex w-full min-w-0 flex-col gap-1";
const CARD_CLASS = "flex flex-col gap-1 py-2 first:pt-0 last:pb-0";
const HEADER_CLASS = "flex items-baseline justify-between gap-inline";
const META_CLASS = "type-label tabular-nums text-muted-foreground";
const VALUE_CLASS = "type-data tabular-nums font-medium";

interface KeyedFundingEntry {
  readonly key: string;
  readonly entry: UserFundingEntry;
}

/** The API can repeat a payment under one hash-time pair; identical payloads collapse onto one row. */
function keyedFundingEntries(entries: readonly UserFundingEntry[]): KeyedFundingEntry[] {
  const seen = new Map<string, number>();
  return entries.map((entry) => {
    const base = `${entry.hash}-${entry.time}`;
    const occurrence = (seen.get(base) ?? 0) + 1;
    seen.set(base, occurrence);
    return { key: `${base}#${occurrence}`, entry };
  });
}

function paymentLabel(usdc: number): string {
  return usdc === 0 ? formatCompactUsd(0) : formatSignedUsd(usdc);
}

function MobileFundingHistoryCard({ entry }: { entry: UserFundingEntry }) {
  const usdc = Number(entry.delta.usdc);

  return (
    <article data-mobile-funding-entry="" className={CARD_CLASS}>
      <header className={HEADER_CLASS}>
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 type-control font-semibold text-foreground">
            {entry.delta.coin}
          </span>
          <span className={`${META_CLASS} truncate`}>{formatTime(entry.time)}</span>
        </span>
        <span
          className={`shrink-0 type-data tabular-nums font-medium ${
            usdc >= 0 ? "text-gain" : "text-loss"
          }`}
        >
          {paymentLabel(usdc)}
        </span>
      </header>

      <div className="flex flex-col">
        <FieldRow
          label="Size"
          value={formatSize(Number(entry.delta.szi))}
          valueClassName={VALUE_CLASS}
        />
        <FieldRow
          label="Position Side"
          value={<PosDirLabel szi={entry.delta.szi} />}
          valueClassName={VALUE_CLASS}
        />
        <FieldRow
          label="Rate"
          value={formatFundingPercent(Number(entry.delta.fundingRate))}
          valueClassName={VALUE_CLASS}
        />
      </div>
    </article>
  );
}

function MobileFundingHistorySkeletons() {
  return (
    <div className={`${LIST_CLASS} ${LIST_SKELETON_RESERVE_CLASS}`}>
      <output aria-live="polite" aria-busy="true" className="sr-only">
        Loading funding history
      </output>
      {[0, 1].map((row) => (
        <article key={row} className={CARD_CLASS} aria-hidden="true">
          <header className={HEADER_CLASS}>
            <span className="flex min-w-0 items-baseline gap-2">
              <Skeleton className="h-[1lh] w-12 type-control" />
              <Skeleton className="h-[1lh] w-20 type-label" />
            </span>
            <Skeleton className="h-[1lh] w-14 type-data" />
          </header>
          <div className="flex flex-col">
            {["size", "side", "rate"].map((field) => (
              <div key={field} className="flex items-center justify-between py-1">
                <Skeleton className="h-[1lh] w-16 type-label" />
                <Skeleton className="h-[1lh] w-20 type-data" />
              </div>
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}

interface FundingEntriesProps {
  funding: readonly UserFundingEntry[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

function MobileFundingEntries({ funding, isLoading, isError, onRetry }: FundingEntriesProps) {
  const entries = funding ?? [];
  const paginated = usePagination(entries, PAGE_SIZE);
  const state = resolveRowStatus({ isLoading, isError, rowCount: entries.length });
  const rows = keyedFundingEntries(paginated.pageData);

  return (
    <div
      data-mobile-funding-list=""
      data-funding-state={state}
      className="flex w-full min-w-0 flex-col"
    >
      {state === "loading" && <MobileFundingHistorySkeletons />}
      {state === "error" && (
        <ErrorState
          title="Couldn't load funding history"
          description="The funding request failed. Check your connection and try again."
          retryAction={onRetry}
          size="sm"
          className="py-4"
        />
      )}
      {state === "empty" && (
        <EmptyState title="No funding payments for this account" className="min-h-0 py-4" />
      )}
      {state === "ready" && (
        <div className={LIST_CLASS}>
          {rows.map(({ key, entry }) => (
            <MobileFundingHistoryCard key={key} entry={entry} />
          ))}
        </div>
      )}
      <Pagination
        currentPage={paginated.currentPage}
        totalPages={paginated.totalPages}
        totalItems={paginated.totalItems}
        pageSize={paginated.pageSize}
        onPageChange={paginated.setPage}
        onPageSizeChange={paginated.setPageSize}
      />
    </div>
  );
}

function OwnFundingHistoryList() {
  const { data, isLoading, isError, refetch } = useUserFunding(undefined, undefined, true);
  return (
    <MobileFundingEntries
      funding={data}
      isLoading={isLoading}
      isError={isError}
      onRetry={() => {
        void refetch();
      }}
    />
  );
}

function WhaleFundingHistoryList({ address }: { address: string }) {
  const { data, isLoading, isError, refetch } = useWhaleFunding(address);
  return (
    <MobileFundingEntries
      funding={data}
      isLoading={isLoading}
      isError={isError}
      onRetry={() => {
        void refetch();
      }}
    />
  );
}

/**
 * The list owns its single funding subscription: `readOnlyAddress` picks the
 * signed-in account (omitted) or a third party's address, so only one of the
 * two funding hooks ever mounts for a given list.
 */
export function MobileFundingHistoryList({
  readOnlyAddress,
}: {
  readOnlyAddress?: string | undefined;
}) {
  if (readOnlyAddress === undefined) return <OwnFundingHistoryList />;
  return <WhaleFundingHistoryList address={readOnlyAddress} />;
}
