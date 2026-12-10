import { remToPx } from "@/core/utils/rem";
import type { LayoutItem } from "./types";

export const LAYOUT_STORAGE_KEY = "0xsignal_layout_config";

/** 26 columns: the chart/book/form split is fixed, and every width/bound/snap step derives from this. */
export const GRID_COLS = 26;

const GRID_ROW_HEIGHT_REM = 2.5;

export const GRID_GUTTER_REM = 0.5;

export const GRID_GUTTER_CSS = `${GRID_GUTTER_REM}rem`;

function gutterCss(count: number): string {
  return `${count * GRID_GUTTER_REM}rem`;
}

/** Row height in px at the current root font-size (per call: the root size is fluid). */
export function getGridRowHeight(): number {
  return remToPx(GRID_ROW_HEIGHT_REM);
}

/** Single source of vertical row pitch (row height + gutter); needs --grid-row-height on the canvas. */
export const GRID_ROW_PITCH_CSS = `calc(var(--grid-row-height) + ${GRID_GUTTER_CSS})`;

export function getGridGutter(): number {
  return remToPx(GRID_GUTTER_REM);
}

/** Smallest footprint a panel stays usable at, in grid cells. */
interface PanelMin {
  minW: number;
  minH: number;
}

type PanelRect = Pick<LayoutItem, "x" | "y" | "w" | "h">;

interface PanelDefinition extends PanelMin {
  id: string;
  initial: PanelRect;
}

const PANELS: PanelDefinition[] = [
  {
    id: "chart",
    minW: 9,
    minH: 6,
    initial: { x: 0, y: 0, w: 15, h: 12 },
  },
  {
    id: "orderbook",
    minW: 4,
    minH: 8,
    initial: { x: 15, y: 0, w: 5, h: 16 },
  },
  {
    id: "orderform",
    minW: 4,
    minH: 8,
    initial: { x: 20, y: 0, w: 6, h: 16 },
  },
  {
    id: "positions",
    minW: 9,
    minH: 3,
    initial: { x: 0, y: 12, w: 15, h: 4 },
  },
];

const PANEL_BY_ID = new Map(PANELS.map((panel) => [panel.id, panel]));

export function panelMin(id: string): PanelMin {
  const panel = PANEL_BY_ID.get(id);
  return panel === undefined ? { minW: 1, minH: 1 } : { minW: panel.minW, minH: panel.minH };
}

function layoutItem(panel: PanelDefinition, rect: PanelRect): LayoutItem {
  return {
    i: panel.id,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    minW: panel.minW,
    minH: panel.minH,
  };
}

export const INITIAL_LAYOUT: LayoutItem[] = PANELS.map((panel) => layoutItem(panel, panel.initial));

export const DEFAULT_ROW_COUNT = INITIAL_LAYOUT.reduce(
  (rows, item) => Math.max(rows, item.y + item.h),
  0,
);

/** A fresh copy of the default layout, so callers never share the module constant. */
export function initialLayoutForViewport(_widthPx: number, _heightPx: number): LayoutItem[] {
  return structuredClone(INITIAL_LAYOUT);
}

export const RESIZE_ROW_CEILING = 512;

/** Fit pitch packs DEFAULT_ROW_COUNT rows into the trading region; only a starting point. */
export const GRID_ROW_HEIGHT_FIT_CSS = `calc((var(--trading-region-height) - var(--trading-header-offset, 0px) - ${gutterCss(DEFAULT_ROW_COUNT - 1)}) / ${DEFAULT_ROW_COUNT})`;

export function gridRowsHeightCss(rowCount: number): string {
  return `calc(${rowCount} * var(--grid-row-height) + ${gutterCss(rowCount - 1)})`;
}
