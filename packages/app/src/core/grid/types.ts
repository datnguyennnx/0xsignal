export interface LayoutItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
}

/** A panel rectangle during a drag or resize gesture. */
export interface ResizeFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Limits a resize gesture must respect, in grid cells. */
export interface ResizeLimits {
  minW: number;
  minH: number;
  minX: number;
  maxX: number;
  minY: number;
  maxRows: number;
}

export type ResizeHandleAxis = "nw" | "n" | "ne" | "e" | "sw" | "s" | "se" | "w";
