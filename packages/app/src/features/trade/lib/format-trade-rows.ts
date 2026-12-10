import {
  NULL_PLACEHOLDER,
  formatFundingPercent,
  formatMarketPrice,
  formatMarketUsdFull,
  formatSignedAbs,
  formatSignedPercent,
} from "@/core/utils/formatters";
import { isSpot } from "@/core/utils/instrument";
import { CACHED_COLUMN_IDS, formatMarketCell } from "../utils/trade-dropdown-columns";
import type { AssetCtxSnapshot } from "./asset-ctx";
import type { MarketRowData } from "./market-row-data";

export { formatMarketCell };

export interface LiveCells {
  readonly price: string;
  readonly change: string;
  readonly funding: string;
  readonly volume: string;
  readonly openInterest: string;
}

export function computeLiveCells(input: {
  row: MarketRowData;
  ctx: AssetCtxSnapshot | undefined;
  midPx: number | undefined;
}): LiveCells {
  const { row, ctx, midPx } = input;
  const price = midPx ?? ctx?.markPx ?? row.markPx;
  const prevDayPx = ctx?.prevDayPx ?? row.prevDayPx;
  const changePct =
    Number.isFinite(price) && Number.isFinite(prevDayPx) && prevDayPx > 0
      ? ((price - prevDayPx) / prevDayPx) * 100
      : null;
  const spot = isSpot(row);
  const fundingRate8h = (ctx?.funding ?? row.funding) * 8;
  const volumeUsd = ctx?.dayNtlVlm ?? row.volumeUsd;
  const markForOi = ctx?.markPx ?? row.markPx;
  const openInterestUsd = (ctx?.openInterest ?? row.openInterest) * markForOi;

  return {
    price: formatMarketPrice(price, row.pxDecimals),
    change:
      changePct === null
        ? NULL_PLACEHOLDER
        : `${formatSignedAbs(price - prevDayPx, row.pxDecimals)} / ${formatSignedPercent(changePct)}`,
    funding: spot ? NULL_PLACEHOLDER : formatFundingPercent(fundingRate8h),
    volume: formatMarketUsdFull(volumeUsd),
    openInterest: spot ? NULL_PLACEHOLDER : formatMarketUsdFull(openInterestUsd),
  };
}

/** Warms the next screen of rows while the browser is idle after the panel opens. */
export function prewarmMarketCells(
  rows: readonly MarketRowData[],
  version: number,
  count = 40,
): void {
  const limit = Math.min(count, rows.length);
  for (let index = 0; index < limit; index += 1) {
    for (const field of CACHED_COLUMN_IDS) {
      formatMarketCell(rows[index], field, version);
    }
  }
}
