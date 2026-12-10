import { readRootFontSizePx, remToPxAt } from "@/core/utils/rem";

/** Footprint of one trade module in the narrow module grid. */
export interface ModuleSize {
  readonly cols: number;
  readonly rows: number;
}

/** Ordered as the narrow grid stacks the trade page; the chart is the largest module. */
export const TRADE_MODULES: Readonly<Record<string, ModuleSize>> = {
  stats: { cols: 2, rows: 1 },
  chart: { cols: 2, rows: 2 },
  book: { cols: 1, rows: 1 },
  form: { cols: 1, rows: 1 },
  bottom: { cols: 2, rows: 1 },
};

export type TradingLayout = "wide" | "split" | "compact";

/** Below 64rem two 1×1 modules cannot pair without pinching both, so the stack wins. */
const TWO_COLUMN_MIN_REM = 64;

/** The wide handoff stays container-measured; the 64rem gate is the app shell's. */
const WIDE_BREAKPOINT_REM = 80;

export function moduleColumnsAt(viewportPx: number): 1 | 2 {
  return viewportPx >= remToPxAt(TWO_COLUMN_MIN_REM, readRootFontSizePx()) ? 2 : 1;
}

/** Never spans more columns than the module declares or the grid offers. */
export function moduleSpanAt(size: ModuleSize, viewportPx: number): 1 | 2 {
  return size.cols >= 2 && moduleColumnsAt(viewportPx) === 2 ? 2 : 1;
}

export function tradingLayoutAt(containerWidthPx: number, viewportWidthPx: number): TradingLayout {
  if (containerWidthPx >= remToPxAt(WIDE_BREAKPOINT_REM, readRootFontSizePx())) return "wide";
  return moduleColumnsAt(viewportWidthPx) === 2 ? "split" : "compact";
}
