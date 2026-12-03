/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import type { IChartApi, ISeriesApi, UTCTimestamp } from "lightweight-charts";
import type { ChartDataPoint, UserFill } from "@0xsignal/shared";

import { buildPoints } from "../../chart/components/trade-markers-overlay-logic";
import { entryMarkersToSeriesMarkers } from "../../chart/lib/series-markers";
import { entryMarkers } from "../../whales/lib/entry-proof";
import {
  buildOverflowTooltip,
  getMarkerMetrics,
  groupMarkersByCandle,
  intervalToSeconds,
  mapEntryMarkersToLogicalMarkers,
  mapFillsToLogicalMarkers,
  overflowSide,
  selectNewestFills,
  type EntryTradeMarker,
  type FillTradeMarker,
  type HyperliquidFill,
} from "./trade-markers";

const userFill = (overrides: Partial<UserFill> = {}): UserFill => ({
  coin: "BTC",
  side: "B",
  dir: "Open Long",
  startPosition: "0",
  sz: "1",
  px: "100",
  fee: "0",
  hash: "0xabc",
  oid: 1,
  tid: 1,
  time: 1_000,
  ...overrides,
});

const hyperFill = (overrides: Partial<HyperliquidFill> = {}): HyperliquidFill => ({
  coin: "BTC",
  px: "100",
  sz: "1",
  side: "B",
  time: 1_000,
  dir: "Open Long",
  hash: "0xabc",
  tid: 1,
  ...overrides,
});

const chart = {
  timeScale: () => ({
    getVisibleRange: () => ({ from: 0, to: 120 }),
    timeToCoordinate: () => 100,
  }),
  paneSize: () => ({ width: 800, height: 400 }),
} as unknown as IChartApi;

const series = {
  priceToCoordinate: (price: number) => 200 - price * 2,
} as unknown as ISeriesApi<"Candlestick">;

const utc = (time: number): UTCTimestamp => time as UTCTimestamp;

describe("entry projection", () => {
  test("keeps only Open fills, preserves the fill price, and maps exposure", () => {
    const markers = entryMarkers([
      userFill({ tid: 1, time: 2_000, dir: "Open Long", side: "B", px: "101.5" }),
      userFill({ tid: 2, time: 1_000, dir: "Open Short", side: "A", px: "99.25" }),
      userFill({ tid: 3, time: 3_000, dir: "Close Long", side: "A", px: "102" }),
      userFill({ tid: 4, time: 4_000, dir: "Close Short", side: "B", px: "98" }),
    ]);

    expect(markers).toEqual([
      { id: "2", coin: "BTC", side: "short", price: 99.25, time: 1_000, dir: "Open Short" },
      { id: "1", coin: "BTC", side: "long", price: 101.5, time: 2_000, dir: "Open Long" },
    ]);
  });

  test("dedupes fills by tid", () => {
    const markers = entryMarkers([
      userFill({ tid: 7, time: 1_000 }),
      userFill({ tid: 7, time: 2_000, px: "101" }),
    ]);

    expect(markers).toHaveLength(1);
  });

  test("keeps the newest 500 and returns ascending order", () => {
    const fills = Array.from({ length: 600 }, (_, index) =>
      userFill({ tid: index + 1, time: 1_000 + index }),
    );

    const markers = entryMarkers(fills);

    expect(markers).toHaveLength(500);
    expect(markers[0]?.time).toBe(1_100);
    expect(markers.at(-1)?.time).toBe(1_599);
  });

  test("filters by the canonical coin key", () => {
    const markers = entryMarkers(
      [userFill({ coin: "BTC", tid: 1 }), userFill({ coin: "ETH", tid: 2 })],
      "btc",
    );

    expect(markers.map((marker) => marker.coin)).toEqual(["BTC"]);
  });
});

describe("marker roles", () => {
  test("legacy bubbles tag exits and other fills without becoming entries", () => {
    const markers = mapFillsToLogicalMarkers(
      [
        hyperFill({ tid: 1, time: 120_000, dir: "Close Long", side: "A" }),
        hyperFill({ tid: 2, time: 120_000, dir: "Buy", side: "B" }),
      ],
      60,
      "BTC",
    );

    expect(markers.map((marker) => marker.role)).toEqual(["exit", "fill"]);
  });

  test("entry rows become entry markers at the fill price and bucket time", () => {
    const entries = entryMarkers([
      userFill({ tid: 3, time: 120_500, dir: "Open Long", px: "95.5" }),
    ]);

    const markers = mapEntryMarkersToLogicalMarkers(entries, 60);

    expect(markers).toEqual([
      { id: "3", time: 120, price: 95.5, side: "long", dir: "Open Long", role: "entry" },
    ]);
  });
});

describe("marker cap and intervals", () => {
  test("a newest-first cap applies before either projection", () => {
    const fills = Array.from({ length: 600 }, (_, index) =>
      hyperFill({ tid: index + 1, time: index + 1 }),
    );

    const capped = selectNewestFills(fills);

    expect(capped).toHaveLength(500);
    expect(capped[0]?.time).toBe(600);
    expect(capped.at(-1)?.time).toBe(101);
  });

  test("interval seconds come from the canonical millisecond parser", () => {
    expect(intervalToSeconds("15m")).toBe(900);
    expect(intervalToSeconds("1h")).toBe(3_600);
    expect(intervalToSeconds("1d")).toBe(86_400);
  });
});

describe("native entry markers", () => {
  const colors = { up: "#16a34a", down: "#dc2626" };

  test("collapse per bucket and side, then map position and colour", () => {
    const entries: EntryTradeMarker[] = [
      { id: "1", time: 60, price: 95, side: "long", dir: "Open Long", role: "entry" },
      { id: "2", time: 60, price: 96, side: "long", dir: "Open Long", role: "entry" },
      { id: "3", time: 60, price: 97, side: "short", dir: "Open Short", role: "entry" },
      { id: "4", time: 120, price: 98, side: "long", dir: "Open Long", role: "entry" },
    ];

    const markers = entryMarkersToSeriesMarkers(entries, colors, new Set([60, 120]));

    expect(markers).toEqual([
      { time: utc(60), position: "aboveBar", shape: "arrowDown", color: "#dc2626", size: 1 },
      { time: utc(60), position: "belowBar", shape: "arrowDown", color: "#16a34a", size: 1 },
      { time: utc(120), position: "belowBar", shape: "arrowDown", color: "#16a34a", size: 1 },
    ]);
  });

  test("drop markers off a loaded candle bucket and keep ascending time", () => {
    const entries: EntryTradeMarker[] = [
      { id: "1", time: 180, price: 95, side: "long", dir: "Open Long", role: "entry" },
      { id: "2", time: 90, price: 96, side: "short", dir: "Open Short", role: "entry" },
      { id: "3", time: 60, price: 97, side: "short", dir: "Open Short", role: "entry" },
    ];

    const markers = entryMarkersToSeriesMarkers(entries, colors, new Set([60, 120, 180]));

    expect(markers.map((marker) => marker.time)).toEqual([utc(60), utc(180)]);
  });
});

describe("overlay points", () => {
  test("entries produce zero overlay points", () => {
    const entries: EntryTradeMarker[] = [
      { id: "1", time: 60, price: 95, side: "long", dir: "Open Long", role: "entry" },
      { id: "2", time: 60, price: 96, side: "short", dir: "Open Short", role: "entry" },
    ];
    const candle: ChartDataPoint = {
      time: 60,
      open: 100,
      high: 100,
      low: 90,
      close: 95,
      volume: 1,
    };

    const points = buildPoints(
      chart,
      series,
      groupMarkersByCandle(entries),
      new Map([[60, candle]]),
      getMarkerMetrics(16),
    );

    expect(points).toEqual([]);
  });

  test("bubbles stay on the existing candle-high stack", () => {
    const bubble: FillTradeMarker = {
      id: "1",
      time: 60,
      price: 95,
      side: "buy",
      dir: "Close Long",
      role: "exit",
    };
    const candle: ChartDataPoint = {
      time: 60,
      open: 100,
      high: 100,
      low: 90,
      close: 95,
      volume: 1,
    };

    const points = buildPoints(
      chart,
      series,
      groupMarkersByCandle([bubble]),
      new Map([[60, candle]]),
      getMarkerMetrics(16),
    );

    expect(points[0]?.y).toBe(-18);
  });

  test("overflow reports both hidden sides and tags the chip", () => {
    const bubbles: FillTradeMarker[] = [90, 91, 92, 93, 94, 95].map((price, index) => ({
      id: String(index + 1),
      time: 60,
      price,
      side: index === 4 ? "sell" : "buy",
      dir: "Close Long",
      role: "exit",
    }));

    const points = buildPoints(
      chart,
      series,
      groupMarkersByCandle(bubbles),
      new Map<number, ChartDataPoint>(),
      getMarkerMetrics(16),
    );
    const overflow = points.find((point) => point.isOverflow === true);

    expect(overflow?.overflowCount).toBe(2);
    expect(overflow?.side).toBe("mixed");
    expect(overflow?.tooltip).toBe("+2 more (1 buy, 1 sell)");
  });

  test("overflow side and label never claim a buy for sell-only hidden fills", () => {
    expect(overflowSide(0, 2)).toBe("sell");
    expect(buildOverflowTooltip(0, 2)).toBe("+2 more sells");
    expect(overflowSide(2, 0)).toBe("buy");
    expect(buildOverflowTooltip(2, 0)).toBe("+2 more buys");
    expect(overflowSide(1, 1)).toBe("mixed");
    expect(buildOverflowTooltip(1, 1)).toBe("+2 more (1 buy, 1 sell)");
  });
});
