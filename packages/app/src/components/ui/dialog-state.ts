const OVERLAY_SELECTOR = [
  "dialog-content",
  "dropdown-menu-content",
  "context-menu-content",
  "popover-content",
  "tooltip-content",
]
  .map((slot) => `[data-slot="${slot}"][data-open]`)
  .join(",");

export function isOverlayOpen(): boolean {
  return document.querySelector(OVERLAY_SELECTOR) !== null;
}
