import { readRootFontSizePx, remToPxAt, subscribeRootFontSize } from "@/core/utils/rem";

/** `md` breakpoint in root rem: the panel is a complementary region above it, a sheet below. */
const IS_SHEET_MIN_REM = 48;

function isSheetAtCurrentWidth(): boolean {
  if (typeof window === "undefined") return false;
  return window.innerWidth < remToPxAt(IS_SHEET_MIN_REM, readRootFontSizePx());
}

export function subscribeIsSheet(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  return subscribeRootFontSize(onChange);
}

export function getIsSheetSnapshot(): boolean {
  return isSheetAtCurrentWidth();
}
