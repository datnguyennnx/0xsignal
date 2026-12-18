import { getRootFontSizePx, remToPxAt, subscribeRootFontSize } from "@/core/utils/rem";
import { MEDIUM_MIN_WIDTH_REM } from "@/lib/form-factor/form-factor";

function isSheetAtCurrentWidth(): boolean {
  if (typeof window === "undefined") return false;
  return window.innerWidth < remToPxAt(MEDIUM_MIN_WIDTH_REM, getRootFontSizePx());
}

const subscribers = new Set<() => void>();
let sheetSnapshot: boolean | null = null;
let unsubscribeRoot: (() => void) | null = null;

function refreshIsSheet(): void {
  const next = isSheetAtCurrentWidth();
  if (next === sheetSnapshot) return;
  sheetSnapshot = next;
  for (const notify of subscribers) notify();
}

export function subscribeIsSheet(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  subscribers.add(onChange);
  if (subscribers.size === 1) {
    sheetSnapshot = isSheetAtCurrentWidth();
    unsubscribeRoot = subscribeRootFontSize(refreshIsSheet);
  }
  return () => {
    if (!subscribers.delete(onChange)) return;
    if (subscribers.size > 0) return;
    unsubscribeRoot?.();
    unsubscribeRoot = null;
    sheetSnapshot = null;
  };
}

export function getIsSheetSnapshot(): boolean {
  if (subscribers.size === 0) return isSheetAtCurrentWidth();
  sheetSnapshot ??= isSheetAtCurrentWidth();
  return sheetSnapshot;
}
