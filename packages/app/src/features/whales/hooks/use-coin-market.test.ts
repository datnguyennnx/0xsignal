/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import {
  countLabel,
  sharePercent,
  sharePercentLabel,
  trackedInterestAnchor,
} from "../lib/coin-models";

describe("sharePercent", () => {
  test("returns the part as a percentage of the total", () => {
    expect(sharePercent(25, 100)).toBe(25);
    expect(sharePercent(600, 1_000)).toBeCloseTo(60);
  });

  test("returns null for a zero or non-finite denominator", () => {
    expect(sharePercent(0, 0)).toBeNull();
    expect(sharePercent(10, Number.NaN)).toBeNull();
  });
});

describe("sharePercentLabel", () => {
  test("prints an em dash when the share is unknown", () => {
    expect(sharePercentLabel(null)).toBe("—");
    expect(sharePercentLabel(Number.NaN)).toBe("—");
  });

  test("floors a side under one percent instead of printing 0.0%", () => {
    expect(sharePercentLabel(0.0141)).toBe("<1%");
  });

  test("truncates at one decimal so a side never prints 100.0%", () => {
    expect(sharePercentLabel(1)).toBe("1.0%");
    expect(sharePercentLabel(79.69)).toBe("79.6%");
    expect(sharePercentLabel(99.99)).toBe("99.9%");
  });

  test("derives each side from its own notional instead of subtracting", () => {
    const long = 500;
    const short = 3_540_000;
    const total = long + short;

    expect(sharePercentLabel(sharePercent(long, total))).toBe("<1%");
    expect(sharePercentLabel(sharePercent(short, total))).toBe("99.9%");
  });
});

describe("countLabel", () => {
  test("pluralizes every count except one", () => {
    expect(countLabel(1, "position")).toBe("1 position");
    expect(countLabel(0, "position")).toBe("0 positions");
    expect(countLabel(2, "position")).toBe("2 positions");
  });
});

describe("trackedInterestAnchor", () => {
  test("compares the dominant tracked side against one-sided open interest", () => {
    expect(trackedInterestAnchor(253_030_000, 790_500_000, 3_351_019_975)).toBe(
      "Tracked shorts hold 23.6% of open interest",
    );
    expect(trackedInterestAnchor(300, 100, 1_000)).toBe(
      "Tracked longs hold 30.0% of open interest",
    );
  });

  test("stays bounded where summing both sides would exceed 100%", () => {
    const long = 60;
    const short = 80;
    const openInterestUsd = 100;

    expect(((long + short) / openInterestUsd) * 100).toBeGreaterThan(100);
    expect(trackedInterestAnchor(long, short, openInterestUsd)).toBe(
      "Tracked shorts hold 80.0% of open interest",
    );
  });

  test("floors a sub-percent share and omits the line without open interest", () => {
    expect(trackedInterestAnchor(400, 100, 1_000_000)).toBe(
      "Tracked longs hold <1% of open interest",
    );
    expect(trackedInterestAnchor(400, 100, null)).toBeNull();
    expect(trackedInterestAnchor(400, 100, 0)).toBeNull();
  });
});
