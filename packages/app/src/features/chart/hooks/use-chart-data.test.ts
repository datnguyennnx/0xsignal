/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import type { UTCTimestamp } from "lightweight-charts";

import type { ChartDataPoint } from "@0xsignal/shared";

import { isUtcTimestamp, toUtcTimestamps, type UtcDated } from "../lib/time";
import { toLastUtcPoint } from "./use-chart-data";

const TIMEFRAME_SEC = 60;
const FIRST_CANDLE_SEC = 1_000_020;
const BAR_COUNT = 10_000;

const utcTimestamp = (seconds: number): UTCTimestamp => {
  if (!isUtcTimestamp(seconds)) throw new Error(`invalid fixture timestamp: ${seconds}`);
  return seconds;
};

const asUtcPoint = (point: ChartDataPoint): UtcDated<ChartDataPoint> => ({
  ...point,
  time: utcTimestamp(point.time),
});

const series = (count: number): ChartDataPoint[] =>
  Array.from({ length: count }, (_, index) => ({
    time: FIRST_CANDLE_SEC + index * TIMEFRAME_SEC,
    open: 100 + index,
    high: 101 + index,
    low: 99 + index,
    close: 100 + index,
    volume: 1,
  }));

describe("useChartData conversion shape", () => {
  test("the tick path converts only the tail bar", () => {
    const last = series(BAR_COUNT).at(-1);
    if (last === undefined) throw new Error("fixture series is empty");

    expect(toLastUtcPoint(last)).toEqual(asUtcPoint(last));
  });

  test("a full-reload conversion covers every bar with its content intact", () => {
    const data = series(BAR_COUNT);
    const converted = toUtcTimestamps(data);

    expect(converted).toHaveLength(BAR_COUNT);
    expect(converted[0]).toEqual(asUtcPoint(data[0]));
    expect(converted[BAR_COUNT - 1]).toEqual(asUtcPoint(data[BAR_COUNT - 1]));
  });

  test("an invalid last timestamp yields no converted point", () => {
    const point = series(1)[0];

    expect(toLastUtcPoint({ ...point, time: Number.NaN })).toBeUndefined();
  });

  test("an empty tail yields no converted point", () => {
    expect(toLastUtcPoint()).toBeUndefined();
  });
});
