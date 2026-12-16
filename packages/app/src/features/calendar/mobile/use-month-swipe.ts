import { useRef } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";

const SWIPE_THRESHOLD = 48;
const AXIS_RATIO = 1.25;

interface SwipeOrigin {
  readonly pointerId: number;
  readonly x: number;
  readonly y: number;
}

interface MonthSwipeOptions {
  readonly onSwipeLeft?: (() => void) | undefined;
  readonly onSwipeRight?: (() => void) | undefined;
}

export interface MonthSwipeHandlers {
  readonly onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  readonly onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  readonly onPointerCancel: () => void;
  readonly style: CSSProperties;
}

function isHorizontalSwipe(dx: number, dy: number): boolean {
  return Math.abs(dx) >= SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy) * AXIS_RATIO;
}

/** A swipe ends in a click on whatever started under the finger; swallow that one click. */
function blockClick(event: MouseEvent): void {
  event.preventDefault();
  event.stopPropagation();
}

/**
 * Listen on the swiped surface, not the document: the synthetic click still travels
 * through it, while an unrelated click (a header Month button) is never swallowed.
 */
function suppressNextClick(surface: HTMLElement): void {
  surface.addEventListener("click", blockClick, { capture: true, once: true });
  window.setTimeout(() => {
    surface.removeEventListener("click", blockClick, true);
  }, 0);
}

/**
 * Horizontal month/week paging for a touch surface. `touch-action: pan-y` keeps vertical
 * scrolling native, and the axis ratio means a mostly vertical drag never pages.
 */
export function useMonthSwipe({
  onSwipeLeft,
  onSwipeRight,
}: MonthSwipeOptions): MonthSwipeHandlers {
  const origin = useRef<SwipeOrigin | null>(null);

  return {
    style: { touchAction: "pan-y" },
    onPointerDown(event) {
      if (event.button !== 0) return;
      origin.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    },
    onPointerUp(event) {
      const start = origin.current;
      if (start === null || start.pointerId !== event.pointerId) return;
      origin.current = null;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (!isHorizontalSwipe(dx, dy)) return;
      const surface: HTMLElement = event.currentTarget;
      suppressNextClick(surface);
      if (dx < 0) onSwipeLeft?.();
      else onSwipeRight?.();
    },
    onPointerCancel() {
      origin.current = null;
    },
  };
}
