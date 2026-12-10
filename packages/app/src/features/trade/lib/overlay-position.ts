import { getRootFontSizePx, remToPxAt } from "@/core/utils/rem";

/** The list paints this many rows before it scrolls; owned by the panel. */
export const PANEL_LIST_ROW_COUNT = 10;
/** A row is `type-body` (0.875rem × 1.5) plus `py-1` (2 × 0.35rem). */
const PANEL_ROW_HEIGHT_REM = 1.3125 + 0.7;

/**
 * The panel's initial row height in px before its ResizeObserver measures a real
 * row; derived from the shared rem composition so there is one source of truth.
 */
export function defaultRowHeightPx(rootFontSizePx: number = getRootFontSizePx()): number {
  return remToPxAt(PANEL_ROW_HEIGHT_REM, rootFontSizePx);
}
