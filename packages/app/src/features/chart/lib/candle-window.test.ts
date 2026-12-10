/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import type { ChartDataPoint } from "@0xsignal/shared";

import { candleWindowKey, candleWindowTimes } from "./candle-window";

const bar = (time: number, close = 100): ChartDataPoint => ({
  time,
  open: close,
  high: close,
  low: close,
  close,
  volume: 1,
});

const series = (times: readonly number[]): ChartDataPoint[] => times.map((time) => bar(time));

describe("candleWindowKey", () => {
  test("an empty series has no window", () => {
    expect(candleWindowKey([])).toBe("0");
  });

  test("a single bar keys on its own edges", () => {
    expect(candleWindowKey(series([60]))).toBe("1:60:60");
  });

  test("a price tick inside the same window keeps the key", () => {
    const before = series([60, 120, 180]);
    const after = before.map((candle) => ({ ...candle, close: candle.close + 5 }));

    expect(candleWindowKey(after)).toBe(candleWindowKey(before));
  });

  test("a window longer than the series keys on the bars present", () => {
    expect(candleWindowKey(series([60, 120]))).not.toBe(candleWindowKey(series([60, 120, 180])));
  });

  test("a window past an offset keys on the tail's edges", () => {
    expect(candleWindowKey(series([60, 120, 180, 240]).slice(2))).toBe("2:180:240");
  });
});

describe("candleWindowTimes", () => {
  test("an empty series yields no times", () => {
    expect(candleWindowTimes([]).size).toBe(0);
  });

  test("a single bar yields its own time", () => {
    expect([...candleWindowTimes(series([60]))]).toEqual([60]);
  });

  test("every bar in the window is present once", () => {
    expect([...candleWindowTimes(series([60, 120, 180]))].sort((a, b) => a - b)).toEqual([
      60, 120, 180,
    ]);
  });

  test("a window longer than the series yields only the bars present", () => {
    expect(candleWindowTimes(series([60, 120])).size).toBe(2);
  });

  test("a window past an offset drops the bars before it", () => {
    expect([...candleWindowTimes(series([60, 120, 180, 240]).slice(2))]).toEqual([180, 240]);
  });
});
