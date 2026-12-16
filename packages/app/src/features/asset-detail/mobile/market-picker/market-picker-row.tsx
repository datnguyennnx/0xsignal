import { memo } from "react";
import { Star } from "lucide-react";
import { cn } from "cn";

import {
  formatCompactUsd,
  formatPrice,
  formatSignedPercent,
  formatSize,
} from "@/core/utils/formatters";
import type { MarketRowData } from "@/features/trade/lib/market-row-data";

/** Star column plus the flexible content column; shared with the loading skeleton. */
export const PICKER_ROW_GRID_CLASS = "grid-cols-[44px_minmax(0,1fr)]";

interface MarketPickerRowProps {
  readonly row: MarketRowData;
  readonly active: boolean;
  readonly starred: boolean;
  readonly onSelect: (asset: { rawCoin: string }) => void;
  readonly onToggleStar: (key: string) => void;
}

export const MarketPickerRow = memo(function MarketPickerRow({
  row,
  active,
  starred,
  onSelect,
  onToggleStar,
}: MarketPickerRowProps) {
  const changeTone =
    row.changePct === null
      ? "text-muted-foreground"
      : row.changePct >= 0
        ? "text-gain"
        : "text-loss";
  const showLeverage = row.marketType === "perp" && row.maxLeverage > 0;
  const showOpenInterest = row.marketType === "perp";

  return (
    <div
      data-picker-row=""
      data-active={active ? "true" : "false"}
      className={`grid min-h-[3.25rem] min-w-0 ${PICKER_ROW_GRID_CLASS} items-stretch data-[active=true]:bg-(--state-selected-fill)`}
    >
      <button
        type="button"
        aria-label={starred ? `Remove ${row.coin} from watchlist` : `Add ${row.coin} to watchlist`}
        aria-pressed={starred}
        data-picker-star={row.key}
        onClick={() => {
          onToggleStar(row.key);
        }}
        className={cn(
          "focus-ring press select-none flex h-full w-full items-center justify-center",
          starred ? "text-warn" : "text-muted-foreground",
        )}
      >
        <Star
          className="size-[18px]"
          strokeWidth={1.75}
          fill={starred ? "currentColor" : "none"}
          aria-hidden="true"
        />
      </button>

      <button
        type="button"
        data-market-row={row.rawCoin}
        data-active={active ? "true" : "false"}
        aria-current={active ? "true" : undefined}
        aria-label={`${row.displaySymbol} market`}
        onClick={() => {
          onSelect(row);
        }}
        className="grid min-h-[3.25rem] min-w-0 grid-cols-[minmax(0,1fr)_auto] select-none items-center gap-2 pe-(--app-page-pad) text-left transition-colors duration-(--dur-fast) focus-ring tap-highlight active:bg-(--control-hover-bg) data-[active=false]:hover:bg-(--control-hover-bg)"
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate type-control font-semibold">{row.displaySymbol}</span>
            {showLeverage && (
              <span className="shrink-0 rounded-control bg-muted/60 px-1 type-label text-muted-foreground">
                {row.maxLeverage}x
              </span>
            )}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 type-label text-muted-foreground">
            <span className="shrink-0">Vol {formatCompactUsd(row.volumeUsd)}</span>
            {showOpenInterest && (
              <span className="truncate">· OI {formatSize(row.openInterest)}</span>
            )}
          </span>
        </span>

        <span className="flex min-w-0 shrink-0 flex-col items-end gap-0.5 tabular-nums">
          <span className="type-data font-medium tabular-nums">
            {formatPrice(row.markPx, row.pxDecimals)}
          </span>
          <span
            data-picker-change={
              row.changePct === null ? "flat" : row.changePct >= 0 ? "gain" : "loss"
            }
            className={cn("type-label font-medium tabular-nums", changeTone)}
          >
            {formatSignedPercent(row.changePct)}
          </span>
        </span>
      </button>
    </div>
  );
});
