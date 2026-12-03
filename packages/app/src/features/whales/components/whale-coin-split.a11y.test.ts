/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import {
  MAX_CHART_PERCENT,
  effectiveMaxPercent,
  stepRenderedPercent,
} from "./whale-coin-split-logic";

const ROOT_16_RAIL_PX = 16 * 16;
const ROOT_24_RAIL_PX = 16 * 24;
const MIN_PERCENT = 55;

describe("effectiveMaxPercent", () => {
  test("root 16px, rail 256px: 1152px container caps at 77.78", () => {
    expect(effectiveMaxPercent(1152, ROOT_16_RAIL_PX)).toBeCloseTo(77.78, 2);
  });

  test("root 16px, rail 256px: 1280px and 1920px containers hit the 80% ceiling", () => {
    expect(effectiveMaxPercent(1280, ROOT_16_RAIL_PX)).toBe(MAX_CHART_PERCENT);
    expect(effectiveMaxPercent(1920, ROOT_16_RAIL_PX)).toBe(MAX_CHART_PERCENT);
  });

  test("zero-width container falls back to 80", () => {
    expect(effectiveMaxPercent(0, ROOT_16_RAIL_PX)).toBe(MAX_CHART_PERCENT);
  });

  test("root 24px, rail 384px: 1152px container caps at 66.67", () => {
    expect(effectiveMaxPercent(1152, ROOT_24_RAIL_PX)).toBeCloseTo(66.67, 2);
  });
});

describe("aria rounding", () => {
  test("rounded rendered share matches the aria value: 77.78 → 78 and 66.67 → 67", () => {
    expect(Math.round(effectiveMaxPercent(1152, ROOT_16_RAIL_PX))).toBe(78);
    expect(Math.round(effectiveMaxPercent(1152, ROOT_24_RAIL_PX))).toBe(67);
  });
});

describe("stepRenderedPercent", () => {
  test("ArrowLeft steps immediately from the clamped rendered share", () => {
    const rendered = 66.6667;
    const cap = effectiveMaxPercent(1152, ROOT_24_RAIL_PX);
    expect(stepRenderedPercent(rendered, -2, MIN_PERCENT, cap)).toBeCloseTo(64.67, 2);
  });

  test("ArrowRight at the max is a no-op", () => {
    expect(stepRenderedPercent(MAX_CHART_PERCENT, 2, MIN_PERCENT, MAX_CHART_PERCENT)).toBe(
      MAX_CHART_PERCENT,
    );
  });

  test("ArrowLeft clamps at the 55% floor", () => {
    expect(stepRenderedPercent(56, -2, MIN_PERCENT, MAX_CHART_PERCENT)).toBe(MIN_PERCENT);
    expect(stepRenderedPercent(MIN_PERCENT, -2, MIN_PERCENT, MAX_CHART_PERCENT)).toBe(MIN_PERCENT);
  });
});
