import type { CSSProperties } from "react";

export const HANDOFF_FADE_CLASS =
  "animate-in fade-in-0 duration-(--dur-fast) ease-out motion-reduce:animate-none";

/**
 * Depth is live: the book settles every `BOOK_SETTLE_MS`, which is not longer
 * than 2× the `--dur-fast` transition, so a tween would still be mid-flight when
 * the next tick lands and the bar would never show the current depth.
 *
 * Passthrough kept for existing call sites; prefer `getDepthStyle` directly.
 */
export function withDepthTransition(style: CSSProperties): CSSProperties {
  return style;
}

export function emptySideNotice(side: "bid" | "ask", levelCount: number): string | null {
  if (levelCount > 0) return null;
  return side === "ask" ? "No ask levels" : "No bid levels";
}
