/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import type { OrderbookData } from "@/core/utils/hyperliquid";
import {
  bookSpread,
  depthPercent,
  popupLevelSummary,
  popupPlacement,
  visibleBookWindow,
} from "./orderbook-depth-model";

type Level = [price: number, size: number, total: number];

function book(asks: Level[], bids: Level[]): OrderbookData {
  return {
    asks: asks.map(([price, size, total]) => ({ price, size, total })),
    bids: bids.map(([price, size, total]) => ({ price, size, total })),
    spread: 0,
    spreadPercent: 0,
    midPrice: 0,
  };
}

describe("visibleBookWindow", () => {
  test("a short book returns every level and the peak total", () => {
    const window = visibleBookWindow(
      book(
        [
          [101, 1, 10],
          [102, 1, 30],
        ],
        [
          [100, 1, 20],
          [99, 1, 40],
        ],
      ),
      5,
      "base",
    );

    expect(window.asks.map((level) => level.price)).toEqual([101, 102]);
    expect(window.bids.map((level) => level.price)).toEqual([100, 99]);
    expect(window.maxTotal).toBe(40);
  });

  test("a book deeper than the window keeps only the visible rows", () => {
    const window = visibleBookWindow(
      book(
        [
          [105, 1, 5],
          [104, 1, 15],
          [103, 1, 25],
        ],
        [
          [100, 1, 10],
          [99, 1, 20],
          [98, 1, 30],
        ],
      ),
      2,
      "base",
    );

    expect(window.asks).toHaveLength(2);
    expect(window.bids).toHaveLength(2);
    expect(window.maxTotal).toBe(20);
  });

  test("quote focus converts sizes and totals before taking the peak", () => {
    const window = visibleBookWindow(book([[2, 3, 6]], [[1, 4, 8]]), 5, "quote");

    expect(window.asks[0]).toMatchObject({ price: 2, size: 6, total: 12 });
    expect(window.bids[0]).toMatchObject({ price: 1, size: 4, total: 8 });
    expect(window.maxTotal).toBe(12);
  });

  test("an empty book has an empty window and no peak", () => {
    expect(visibleBookWindow(book([], []), 5, "base")).toEqual({
      asks: [],
      bids: [],
      maxTotal: 0,
    });
  });
});

describe("bookSpread", () => {
  test("the spread is the best ask minus the best bid", () => {
    expect(bookSpread(book([[101, 1, 1]], [[100, 1, 1]]))).toEqual({ value: 1, percent: 1 });
  });

  test("a zero spread reports zero", () => {
    expect(bookSpread(book([[100, 1, 1]], [[100, 1, 1]]))).toEqual({ value: 0, percent: 0 });
  });

  test("an empty book has no spread", () => {
    expect(bookSpread(book([], []))).toEqual({ value: 0, percent: 0 });
  });
});

describe("popupLevelSummary", () => {
  test("accumulates size and average price through the hovered level", () => {
    const summary = popupLevelSummary(
      book(
        [
          [101, 2, 2],
          [102, 3, 5],
        ],
        [],
      ),
      { price: 102, size: 3, total: 5, side: "ask" },
      "base",
    );

    expect(summary?.cumulativeSize).toBe(5);
    expect(summary?.avgPrice).toBeCloseTo(101.6);
  });

  test("an unknown price keeps the target unchanged", () => {
    const target = { price: 555, size: 1, total: 1, side: "bid" as const };
    expect(popupLevelSummary(book([], []), target, "base")).toEqual(target);
  });

  test("no hover target yields no summary", () => {
    expect(popupLevelSummary(book([], []), null, "base")).toBeNull();
  });
});

describe("popupPlacement", () => {
  const metrics = { heightPx: 100, gapPx: 8, widthPx: 256 };

  test("a row at the right edge flips the popup to the left of the book", () => {
    const placement = popupPlacement(
      {
        rowTop: 150,
        rowHeight: 20,
        bounds: { top: 100, right: 900, bottom: 600, left: 800 },
        viewportWidth: 1000,
      },
      metrics,
    );

    expect(placement).toEqual({ left: 536, top: 160, widthPx: 256, measured: true });
  });

  test("a row at the left edge clamps the popup inside the viewport", () => {
    const placement = popupPlacement(
      {
        rowTop: 100,
        rowHeight: 20,
        bounds: { top: 100, right: 260, bottom: 200, left: 20 },
        viewportWidth: 300,
      },
      metrics,
    );

    expect(placement?.left).toBe(8);
    expect(placement?.widthPx).toBe(256);
    expect(placement?.measured).toBe(true);
  });

  test("no anchor yields no geometry", () => {
    expect(popupPlacement(null, metrics)).toBeNull();
  });
});

describe("depthPercent", () => {
  test("scales the total against the peak to one decimal", () => {
    expect(depthPercent(25, 40)).toBe(62.5);
    expect(depthPercent(40, 40)).toBe(100);
  });

  test("an empty peak reports zero", () => {
    expect(depthPercent(10, 0)).toBe(0);
  });
});
