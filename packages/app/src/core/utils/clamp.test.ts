/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { clamp } from "./clamp";

describe("clamp", () => {
  test("returns a value already inside the range", () => {
    expect(clamp(0.5, 0, 1)).toBe(0.5);
  });

  test("raises a value below the minimum", () => {
    expect(clamp(-3, 0, 10)).toBe(0);
  });

  test("lowers a value above the maximum", () => {
    expect(clamp(12, 0, 10)).toBe(10);
  });

  test("propagates NaN instead of inventing a bound", () => {
    expect(clamp(Number.NaN, 0, 1)).toBeNaN();
  });

  test("collapses an inverted range to its midpoint", () => {
    expect(clamp(7, 10, 0)).toBe(5);
    expect(clamp(2, 4, 2)).toBe(3);
  });
});
