import { useEffect } from "react";

const EDGE_PX = 20;
const THRESHOLD_PX = 64;
const VERTICAL_TOLERANCE_PX = 32;

const SKIP_SELECTOR = [
  '[role="dialog"]',
  "[data-sheet]",
  "input",
  "textarea",
  "select",
  '[contenteditable="true"]',
  "canvas",
  "[data-chart-tap-surface]",
].join(",");

interface SwipeStart {
  readonly pointerId: number;
  readonly x: number;
  readonly y: number;
}

function startedOnSkippedSurface(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(SKIP_SELECTOR) !== null;
}

export function useMobileEdgeSwipe(enabled: boolean, onBack: () => void): void {
  useEffect(() => {
    if (!enabled) return () => {};

    let start: SwipeStart | null = null;

    const reset = (): void => {
      start = null;
    };

    const handlePointerDown = (event: PointerEvent): void => {
      if (event.button !== 0 || event.clientX > EDGE_PX) {
        reset();
        return;
      }
      if (startedOnSkippedSurface(event.target)) {
        reset();
        return;
      }
      start = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    };

    const handlePointerMove = (event: PointerEvent): void => {
      if (start === null || event.pointerId !== start.pointerId) return;
      const deltaX = event.clientX - start.x;
      const deltaY = event.clientY - start.y;
      if (Math.abs(deltaY) > VERTICAL_TOLERANCE_PX && Math.abs(deltaY) >= Math.abs(deltaX)) {
        reset();
      }
    };

    const handlePointerUp = (event: PointerEvent): void => {
      if (start === null || event.pointerId !== start.pointerId) return;
      const deltaX = event.clientX - start.x;
      const deltaY = event.clientY - start.y;
      reset();
      if (deltaX >= THRESHOLD_PX && Math.abs(deltaY) <= Math.abs(deltaX)) onBack();
    };

    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("pointermove", handlePointerMove, true);
    window.addEventListener("pointerup", handlePointerUp, true);
    window.addEventListener("pointercancel", reset, true);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("pointermove", handlePointerMove, true);
      window.removeEventListener("pointerup", handlePointerUp, true);
      window.removeEventListener("pointercancel", reset, true);
    };
  }, [enabled, onBack]);
}
