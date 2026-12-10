import type { ResizeFrame, ResizeHandleAxis } from "@/core/grid/types";

interface ResizeBounds {
  minW: number;
  minH: number;
  maxW: number;
  maxH: number;
  minX: number;
  minY: number;
}

const KEY_STEP = 1;

export function clampSpan(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, Math.max(min, max)));
}

function keyStep(key: string): number {
  if (key === "ArrowRight" || key === "ArrowDown") return KEY_STEP;
  if (key === "ArrowLeft" || key === "ArrowUp") return -KEY_STEP;
  return 0;
}

export function keyResizeFrame(
  axis: ResizeHandleAxis,
  frame: ResizeFrame,
  key: string,
  bounds: ResizeBounds,
): ResizeFrame | null {
  const step = keyStep(key);
  if (step === 0) return null;

  const { minW, minH, maxW, maxH, minX, minY } = bounds;
  let { x, y, w, h } = frame;

  if (axis.includes("e")) {
    w = clampSpan(w + step, minW, maxW);
  } else if (axis.includes("w")) {
    const right = x + w;
    w = clampSpan(w - step, minW, Math.min(maxW, right - minX));
    x = right - w;
  }

  if (axis.includes("s")) {
    h = clampSpan(h + step, minH, maxH);
  } else if (axis.includes("n")) {
    const bottom = y + h;
    h = clampSpan(h - step, minH, Math.min(maxH, bottom - minY));
    y = bottom - h;
  }

  return { x, y, w, h };
}
