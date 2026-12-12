import type { DisplayOrderbookLevel } from "@/core/utils/hyperliquid";
import { clamp } from "@/core/utils/clamp";
import { toQuoteDenom } from "../utils/orderbook-utils";

export type BookSide = "bid" | "ask";

export interface OrderbookBook {
  readonly asks: readonly DisplayOrderbookLevel[];
  readonly bids: readonly DisplayOrderbookLevel[];
}

export interface VisibleBookWindow {
  asks: DisplayOrderbookLevel[];
  bids: DisplayOrderbookLevel[];
  maxTotal: number;
}

export function visibleBookWindow(
  book: OrderbookBook,
  visibleRows: number,
  pairFocus: string,
): VisibleBookWindow {
  const askLevels = book.asks.slice(0, visibleRows);
  const bidLevels = book.bids.slice(0, visibleRows);
  const asks = pairFocus === "quote" ? askLevels.map((level) => toQuoteDenom(level)) : askLevels;
  const bids = pairFocus === "quote" ? bidLevels.map((level) => toQuoteDenom(level)) : bidLevels;

  let peakTotal = 0;
  for (const level of asks) peakTotal = Math.max(peakTotal, level.total);
  for (const level of bids) peakTotal = Math.max(peakTotal, level.total);

  return { asks, bids, maxTotal: Math.round(peakTotal * 100) / 100 };
}

export interface BookSpread {
  value: number;
  percent: number;
}

export function bookSpread(book: OrderbookBook): BookSpread {
  if (book.asks.length === 0 || book.bids.length === 0) {
    return { value: 0, percent: 0 };
  }

  const bestAsk = book.asks[0]?.price || 0;
  const bestBid = book.bids[0]?.price || 0;
  const value = bestAsk - bestBid;
  return { value, percent: bestBid > 0 ? (value / bestBid) * 100 : 0 };
}

export interface PopupSummary {
  price: number;
  size: number;
  total: number;
  side: BookSide;
  avgPrice?: number;
  cumulativeSize?: number;
}

export function popupLevelSummary(
  book: OrderbookBook,
  hoverTarget: PopupSummary | null,
  pairFocus: string,
): PopupSummary | null {
  if (hoverTarget === null) return null;

  const rawLevels = hoverTarget.side === "ask" ? book.asks : book.bids;
  const targetIndex = rawLevels.findIndex(
    (level) => Math.abs(level.price - hoverTarget.price) < 1e-8,
  );
  if (targetIndex === -1) return { ...hoverTarget };

  const levels = pairFocus === "quote" ? rawLevels.map((level) => toQuoteDenom(level)) : rawLevels;

  let cumulativeSize = 0;
  let weightedPriceSum = 0;
  for (let index = 0; index <= targetIndex; index += 1) {
    const level = levels[index];
    cumulativeSize += level.size;
    weightedPriceSum += level.price * level.size;
  }

  return {
    ...hoverTarget,
    avgPrice: cumulativeSize > 0 ? weightedPriceSum / cumulativeSize : 0,
    cumulativeSize,
  };
}

export interface PopupBounds {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PopupAnchorBox {
  rowTop: number;
  rowHeight: number;
  bounds: PopupBounds;
  viewportWidth: number;
}

export interface PopupMetrics {
  heightPx: number;
  gapPx: number;
  widthPx: number;
}

export interface PopupPlacement {
  left: number;
  top: number;
  widthPx: number;
  measured: boolean;
}

export function popupPlacement(
  anchor: PopupAnchorBox | null,
  metrics: PopupMetrics,
): PopupPlacement | null {
  if (anchor === null) return null;

  const { bounds, rowHeight, rowTop, viewportWidth } = anchor;
  const { gapPx, heightPx, widthPx: preferredWidthPx } = metrics;
  const widthPx = Math.max(0, Math.min(preferredWidthPx, viewportWidth - gapPx * 2));
  const preferredLeft = bounds.right + gapPx;
  const flippedLeft = bounds.left - gapPx - widthPx;
  const boundedLeft =
    preferredLeft + widthPx <= viewportWidth - gapPx ? preferredLeft : flippedLeft;
  const left = clamp(boundedLeft, gapPx, Math.max(gapPx, viewportWidth - gapPx - widthPx));

  const halfHeightPx = heightPx / 2;
  const minTop = bounds.top + gapPx + halfHeightPx;
  const maxTop = Math.max(minTop, bounds.bottom - gapPx - halfHeightPx);
  const rowCenterY = rowTop + rowHeight / 2;
  const top = clamp(rowCenterY, minTop, maxTop);

  return { left, top, widthPx, measured: heightPx > 0 };
}

export function depthPercent(total: number, maxTotal: number): number {
  return maxTotal > 0 ? Math.round((total / maxTotal) * 1000) / 10 : 0;
}

export function orderbookMid(book: OrderbookBook): number {
  const bestBid = book.bids[0]?.price ?? 0;
  const bestAsk = book.asks[0]?.price ?? 0;
  return bestBid > 0 && bestAsk > 0 ? (bestBid + bestAsk) / 2 : 0;
}
