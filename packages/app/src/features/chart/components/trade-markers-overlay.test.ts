/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import type { ChartDataPoint } from "@0xsignal/shared";
import type { IChartApi, ISeriesApi } from "lightweight-charts";

import {
  getMarkerMetrics,
  groupMarkersByCandle,
  type FillTradeMarker,
} from "@/features/trade/utils/trade-markers";

import { buildPoints, candleMapKey } from "./trade-markers-overlay-logic";

const TIMEFRAME_SEC = 60;
const FIRST_CANDLE_SEC = 1_000_020;
const GROUP_TIME = FIRST_CANDLE_SEC;
const MARKER_METRICS = getMarkerMetrics(16);

const candle = (index: number, high = 101, low = 99): ChartDataPoint => ({
  time: FIRST_CANDLE_SEC + index * TIMEFRAME_SEC,
  open: 100,
  high,
  low,
  close: 100,
  volume: 1,
});

const chartInRange = (from: number, to: number): IChartApi =>
  ({
    timeScale: () => ({
      getVisibleRange: () => ({ from, to }),
      timeToCoordinate: () => 100,
    }),
    paneSize: () => ({ width: 800, height: 400 }),
  }) as unknown as IChartApi;

const series = {
  priceToCoordinate: (price: number) => 200 - price * 2,
} as unknown as ISeriesApi<"Candlestick">;

const bubble = (id: string, price: number, side: "buy" | "sell" = "buy"): FillTradeMarker => ({
  id,
  time: GROUP_TIME,
  price,
  side,
  dir: "Close Long",
  role: "exit",
});

describe("candleMapKey", () => {
  test("a recreated array with identical values keeps the same key", () => {
    const candles = [candle(0), candle(1), candle(2)];
    const recreated = candles.map((entry) => ({ ...entry }));

    expect(candleMapKey(recreated)).toBe(candleMapKey(candles));
  });

  test("a moved last high changes the key so marker stacking refreshes", () => {
    const candles = [candle(0), candle(1), candle(2)];
    const ticked = [candle(0), candle(1), candle(2, 105)];

    expect(candleMapKey(ticked)).not.toBe(candleMapKey(candles));
  });
});

describe("bubble layer", () => {
  test("stacks bubbles upward from the candle high in price order", () => {
    const points = buildPoints(
      chartInRange(GROUP_TIME - TIMEFRAME_SEC, GROUP_TIME + TIMEFRAME_SEC),
      series,
      groupMarkersByCandle([bubble("1", 90), bubble("2", 91), bubble("3", 92)]),
      new Map([[GROUP_TIME, candle(0, 100, 99)]]),
      MARKER_METRICS,
    );

    expect(points.map((point) => point.y)).toEqual([-18, -43, -68]);
    expect(points.map((point) => point.tooltip)).toEqual([
      "Close Long at $90.00",
      "Close Long at $91.00",
      "Close Long at $92.00",
    ]);
    expect(points.every((point) => point.tipPlacement === "right")).toBe(true);
  });

  test("collapses the hidden tail into a side-tagged overflow chip", () => {
    const bubbles = [90, 91, 92, 93, 94, 95].map((price, index) =>
      bubble(String(index + 1), price, "sell"),
    );

    const points = buildPoints(
      chartInRange(GROUP_TIME - TIMEFRAME_SEC, GROUP_TIME + TIMEFRAME_SEC),
      series,
      groupMarkersByCandle(bubbles),
      new Map([[GROUP_TIME, candle(0, 100, 99)]]),
      MARKER_METRICS,
    );
    const overflow = points.find((point) => point.isOverflow === true);

    expect(points.filter((point) => point.isOverflow !== true)).toHaveLength(4);
    expect(overflow).toMatchObject({
      key: `overflow:${GROUP_TIME}`,
      side: "sell",
      tooltip: "+2 more sells",
      overflowCount: 2,
      y: -118,
    });
  });

  test("culls groups outside the visible time range", () => {
    const points = buildPoints(
      chartInRange(GROUP_TIME - TIMEFRAME_SEC, GROUP_TIME + TIMEFRAME_SEC),
      series,
      groupMarkersByCandle([
        bubble("inside", 95),
        { ...bubble("outside", 95), time: GROUP_TIME + 2 * TIMEFRAME_SEC },
      ]),
      new Map<number, ChartDataPoint>(),
      MARKER_METRICS,
    );

    expect(points.map((point) => point.key)).toEqual([`${GROUP_TIME}:inside`]);
  });
});
