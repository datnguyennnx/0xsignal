import { useCallback, useMemo, useState } from "react";

import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import type { MarketRowData } from "@/features/trade/lib/market-row-data";

import { MarketPickerRow, PICKER_ROW_GRID_CLASS } from "./market-picker-row";

export const MARKET_ROW_WINDOW_SIZE = 24;
const MARKET_ROW_WINDOW_STEP = 24;
const LOAD_MORE_ROOT_MARGIN = "600px 0px";

export interface RowWindow {
  readonly limit: number;
  readonly remaining: number;
  readonly hasMore: boolean;
  readonly showMore: () => void;
}

export function useRowWindow(total: number, resetKey: string): RowWindow {
  const [state, setState] = useState(() => ({
    key: resetKey,
    limit: MARKET_ROW_WINDOW_SIZE,
  }));
  if (state.key !== resetKey) {
    setState({ key: resetKey, limit: MARKET_ROW_WINDOW_SIZE });
  }
  const limit = state.key === resetKey ? state.limit : MARKET_ROW_WINDOW_SIZE;
  const showMore = useCallback(() => {
    setState((current) => ({
      key: resetKey,
      limit:
        (current.key === resetKey ? current.limit : MARKET_ROW_WINDOW_SIZE) +
        MARKET_ROW_WINDOW_STEP,
    }));
  }, [resetKey]);
  const remaining = Math.max(0, total - limit);
  return { limit, remaining, hasMore: remaining > 0, showMore };
}

function RowLoadMoreSentinel({ onLoadMore }: { readonly onLoadMore: () => void }) {
  const sentinelRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (node === null || typeof IntersectionObserver !== "function") return () => {};
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) onLoadMore();
        },
        { rootMargin: LOAD_MORE_ROOT_MARGIN },
      );
      observer.observe(node);
      return () => {
        observer.disconnect();
      };
    },
    [onLoadMore],
  );

  return <div ref={sentinelRef} data-row-sentinel="" aria-hidden="true" className="h-px w-full" />;
}

interface MarketRowShowMoreProps {
  readonly remaining: number;
  readonly onShowMore: () => void;
}

export function MarketRowShowMore({ remaining, onShowMore }: MarketRowShowMoreProps) {
  return (
    <>
      <RowLoadMoreSentinel onLoadMore={onShowMore} />
      <button
        type="button"
        data-show-more=""
        onClick={onShowMore}
        className="focus-ring press flex min-h-[3.25rem] w-full items-center justify-center px-(--space-3) type-label font-medium text-secondary-foreground"
      >
        Show more ({remaining})
      </button>
    </>
  );
}

interface MarketPickerListProps {
  readonly rows: readonly MarketRowData[];
  readonly activeCoin: string;
  readonly starredKeys: ReadonlySet<string>;
  readonly resetKey: string;
  readonly onSelect: (asset: { rawCoin: string }) => void;
  readonly onToggleStar: (key: string) => void;
}

export function MarketPickerList({
  rows,
  activeCoin,
  starredKeys,
  resetKey,
  onSelect,
  onToggleStar,
}: MarketPickerListProps) {
  const rowWindow = useRowWindow(rows.length, resetKey);
  const visibleRows = useMemo(() => rows.slice(0, rowWindow.limit), [rows, rowWindow.limit]);

  return (
    <div data-market-picker-list="" className="flex w-full min-w-0 flex-col gap-0.5">
      {visibleRows.map((row) => (
        <MarketPickerRow
          key={row.key}
          row={row}
          active={row.rawCoin.toLowerCase() === activeCoin}
          starred={starredKeys.has(row.key)}
          onSelect={onSelect}
          onToggleStar={onToggleStar}
        />
      ))}
      {rowWindow.hasMore && (
        <MarketRowShowMore remaining={rowWindow.remaining} onShowMore={rowWindow.showMore} />
      )}
    </div>
  );
}

const SKELETON_ROWS = 8;
const PICKER_ROW_MIN_HEIGHT_CLASS = "min-h-[3.25rem]";

function MarketPickerSkeletonRow() {
  return (
    <div
      data-picker-skeleton-row=""
      className={`grid min-w-0 ${PICKER_ROW_GRID_CLASS} items-stretch ${PICKER_ROW_MIN_HEIGHT_CLASS}`}
    >
      <div className="flex h-full w-full items-center justify-center">
        <Skeleton surface="flat" className="size-[18px] rounded-full" />
      </div>
      <div
        className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 pe-(--app-page-pad) ${PICKER_ROW_MIN_HEIGHT_CLASS}`}
      >
        <div className="flex min-w-0 flex-col gap-0.5">
          <SkeletonText surface="flat" className="w-24 type-control" />
          <SkeletonText surface="flat" className="w-32 type-label" />
        </div>
        <div className="flex min-w-0 shrink-0 flex-col items-end gap-0.5">
          <SkeletonText surface="flat" className="w-16 type-data" />
          <SkeletonText surface="flat" className="w-12 type-label" />
        </div>
      </div>
    </div>
  );
}

export function MarketPickerSkeleton() {
  return (
    <>
      <output aria-live="polite" aria-busy="true" className="sr-only">
        Loading markets
      </output>
      <div
        data-market-picker-skeleton=""
        aria-hidden="true"
        className="flex w-full min-w-0 flex-col gap-0.5"
      >
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <MarketPickerSkeletonRow key={index} />
        ))}
      </div>
    </>
  );
}
