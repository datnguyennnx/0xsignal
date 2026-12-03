import type { ChartDataPoint } from "@0xsignal/shared";
import type { IChartApi, ISeriesApi } from "lightweight-charts";
import {
  buildOverflowTooltip,
  buildTooltipText,
  MAX_STACK_PER_CANDLE,
  overflowSide,
  type FillTradeMarker,
  type MarkerGroup,
  type MarkerMetrics,
  type OverflowSide,
} from "@/features/trade/utils/trade-markers";
import { isUtcTimestamp } from "../lib/time";

/**
 * Identity for the candle→bar lookup the markers stack against. The last bar's
 * high/low are part of the key: a forming bar can move without changing length
 * or timestamps, and its high anchors the bubble column.
 */
export const candleMapKey = (candles: readonly ChartDataPoint[]): string => {
  const first = candles[0];
  const last = candles.at(-1);
  if (first === undefined || last === undefined) return "0";
  return `${candles.length}:${first.time}:${last.time}:${last.high}:${last.low}`;
};

/** Bubble direction or an overflow chip that hides both. */
type OverlaySide = "buy" | "sell" | OverflowSide;

export type TooltipPlacement = "above" | "right" | "left";

export interface OverlayPoint {
  /** Unique per rendered bubble: fill id scoped to its candle bucket (or the bucket chip). */
  key: string;
  id: string;
  x: number;
  y: number;
  side: OverlaySide;
  role: FillTradeMarker["role"];
  tooltip: string;
  /** If true, render as a "+N" summary marker. */
  isOverflow?: boolean;
  overflowCount?: number;
  /** Tooltip anchor; identical for every bubble of one group. */
  tipX: number;
  tipY: number;
  tipPlacement: TooltipPlacement;
}

/** A bubble's vertical slot before the group's tooltip anchor is known. */
interface StackEntry {
  key: string;
  id: string;
  y: number;
  side: "buy" | "sell" | OverflowSide;
  role: "exit" | "fill";
  tooltip: string;
  isOverflow?: boolean;
  overflowCount?: number;
}

function topmostY(stack: readonly StackEntry[]): number {
  let top = Number.POSITIVE_INFINITY;
  for (let i = 0; i < stack.length; i++) {
    if (stack[i].y < top) top = stack[i].y;
  }
  return top;
}

const clamp = (value: number, min: number, max: number): number =>
  max < min ? (min + max) / 2 : Math.min(Math.max(value, min), max);

/**
 * Tooltip goes above the topmost bubble; it flips beside the stack only when the
 * plot's top edge is too close, so it never drops onto the candle it describes.
 */
function placeTooltip(
  x: number,
  stackTopY: number,
  pane: { readonly width: number; readonly height: number },
  metrics: MarkerMetrics,
): { tipX: number; tipY: number; tipPlacement: TooltipPlacement } {
  const radius = metrics.markerDiameter / 2;
  const centerX = clamp(
    x,
    metrics.overlayEdgePad + metrics.tooltipHalfWidth,
    pane.width - metrics.overlayEdgePad - metrics.tooltipHalfWidth,
  );
  const aboveY = stackTopY - radius - metrics.tooltipGap;

  if (aboveY - metrics.tooltipHeight >= metrics.overlayEdgePad) {
    return { tipX: centerX, tipY: aboveY, tipPlacement: "above" };
  }

  const sideY = clamp(
    stackTopY,
    metrics.overlayEdgePad + metrics.tooltipHeight / 2,
    pane.height - metrics.overlayEdgePad - metrics.tooltipHeight / 2,
  );
  const rightX = x + radius + metrics.tooltipGap;
  if (rightX + metrics.tooltipHalfWidth * 2 <= pane.width - metrics.overlayEdgePad) {
    return { tipX: rightX, tipY: sideY, tipPlacement: "right" };
  }
  const leftX = x - radius - metrics.tooltipGap;
  if (leftX - metrics.tooltipHalfWidth * 2 >= metrics.overlayEdgePad) {
    return { tipX: leftX, tipY: sideY, tipPlacement: "left" };
  }
  // No room beside the stack either: pin to the plot's top edge, still above the candle.
  return {
    tipX: centerX,
    tipY: metrics.overlayEdgePad + metrics.tooltipHeight,
    tipPlacement: "above",
  };
}

/** Bubble column for one bucket, stacked upward from its candle high. */
function buildBubbleStack(
  bubbles: readonly FillTradeMarker[],
  groupTime: number,
  highY: number | null,
  series: ISeriesApi<"Candlestick">,
  radius: number,
  step: number,
  metrics: MarkerMetrics,
): StackEntry[] {
  const hasOverflow = bubbles.length > MAX_STACK_PER_CANDLE;
  const individualCount = hasOverflow ? MAX_STACK_PER_CANDLE - 1 : bubbles.length;
  const stack: StackEntry[] = [];

  for (let i = 0; i < individualCount; i++) {
    const marker = bubbles[i];
    let y: number;
    if (highY === null) {
      // No candle loaded for this bucket (fill outside the fetched history):
      // stay on the fill price, and drop the marker if that has no coordinate.
      const fillY = series.priceToCoordinate(marker.price);
      if (fillY === null) continue;
      y = fillY - radius - metrics.markerOffsetTop;
      while (stack.some((entry) => Math.abs(entry.y - y) < step)) y -= step;
    } else {
      y = highY - radius - metrics.markerOffsetTop - stack.length * step;
    }
    stack.push({
      key: `${groupTime}:${marker.id}`,
      id: marker.id,
      y,
      side: marker.side,
      role: marker.role,
      tooltip: buildTooltipText(marker),
    });
  }

  if (!hasOverflow || stack.length === 0) return stack;

  const hidden = bubbles.slice(individualCount);
  let buyCount = 0;
  for (let i = 0; i < hidden.length; i++) {
    if (hidden[i].side === "buy") buyCount += 1;
  }
  const sellCount = hidden.length - buyCount;

  stack.push({
    key: `overflow:${groupTime}`,
    id: `overflow-${groupTime}`,
    y: topmostY(stack) - step,
    side: overflowSide(buyCount, sellCount),
    role: "fill",
    tooltip: buildOverflowTooltip(buyCount, sellCount),
    isOverflow: true,
    overflowCount: hidden.length,
  });

  return stack;
}

/** Positions every marker for the current viewport. Pure: same inputs, same pixels. */
export function buildPoints(
  chart: IChartApi,
  series: ISeriesApi<"Candlestick">,
  groups: readonly MarkerGroup[],
  candleMap: Map<number, ChartDataPoint>,
  metrics: MarkerMetrics,
): OverlayPoint[] {
  const radius = metrics.markerDiameter / 2;
  const step = metrics.markerDiameter + metrics.markerGap;
  const ts = chart.timeScale();
  const visibleRange = ts.getVisibleRange();
  const pane = chart.paneSize();
  const result: OverlayPoint[] = [];

  for (let g = 0; g < groups.length; g++) {
    const group = groups[g];
    if (!isUtcTimestamp(group.time)) continue;

    // Cull markers outside the visible range.
    if (
      visibleRange &&
      (group.time < Number(visibleRange.from) || group.time > Number(visibleRange.to))
    ) {
      continue;
    }

    const x = ts.timeToCoordinate(group.time);
    if (x === null) continue;

    const bubbles: FillTradeMarker[] = [];
    for (let i = 0; i < group.items.length; i++) {
      const marker = group.items[i];
      // Entries are native series markers; the overlay must never draw them.
      if (marker.role !== "entry") bubbles.push(marker);
    }

    if (bubbles.length === 0) continue;

    const candle = candleMap.get(group.time);
    const highY = candle === undefined ? null : series.priceToCoordinate(candle.high);
    const stack = buildBubbleStack(bubbles, group.time, highY, series, radius, step, metrics);

    if (stack.length === 0) continue;

    const tip = placeTooltip(x, topmostY(stack), pane, metrics);
    for (let i = 0; i < stack.length; i++) {
      result.push({ ...stack[i], x, ...tip });
    }
  }

  return result;
}
