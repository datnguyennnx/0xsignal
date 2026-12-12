import type { MarketRowData } from "@/features/trade/lib/market-row-data";

import { MarketPickerRow } from "./market-picker-row";

interface MarketPickerListProps {
  readonly rows: readonly MarketRowData[];
  readonly activeCoin: string;
  readonly starredKeys: ReadonlySet<string>;
  readonly onSelect: (asset: { rawCoin: string }) => void;
  readonly onToggleStar: (key: string) => void;
}

export function MarketPickerList({
  rows,
  activeCoin,
  starredKeys,
  onSelect,
  onToggleStar,
}: MarketPickerListProps) {
  return (
    <div data-market-picker-list="" className="flex w-full min-w-0 flex-col">
      {rows.map((row) => (
        <MarketPickerRow
          key={row.key}
          row={row}
          active={row.rawCoin.toLowerCase() === activeCoin}
          starred={starredKeys.has(row.key)}
          onSelect={onSelect}
          onToggleStar={onToggleStar}
        />
      ))}
    </div>
  );
}

const SKELETON_ROWS = 8;

export function MarketPickerSkeleton() {
  return (
    <>
      <output className="sr-only">Loading markets</output>
      <div data-market-picker-skeleton="" aria-hidden="true" className="flex min-w-0 flex-col">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <div
            key={index}
            className="flex min-h-[60px] items-center gap-3 border-b border-border/40 ps-4 pe-(--app-page-pad)"
          >
            <span className="h-3 w-24 rounded bg-muted/60" />
            <span className="ms-auto h-3 w-16 rounded bg-muted/40" />
          </div>
        ))}
      </div>
    </>
  );
}
