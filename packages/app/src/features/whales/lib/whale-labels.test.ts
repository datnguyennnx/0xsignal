/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { ordinal, subjectCaption } from "./whale-labels";

describe("ordinal", () => {
  test("appends the suffix for each unit and teen exception", () => {
    const cases: Array<[number, string]> = [
      [1, "1st"],
      [2, "2nd"],
      [3, "3rd"],
      [4, "4th"],
      [11, "11th"],
      [12, "12th"],
      [13, "13th"],
      [21, "21st"],
      [22, "22nd"],
      [101, "101st"],
      [111, "111th"],
    ];
    for (const [value, expected] of cases) {
      expect(ordinal(value), String(value)).toBe(expected);
    }
  });
});

describe("subjectCaption", () => {
  test("renders a long subject with its percentile share", () => {
    expect(subjectCaption({ rank: 2, total: 2, side: "long", sharePercent: 60 })).toBe(
      "This whale · 2nd of 2 longs · 60.0% of tracked long",
    );
  });

  test("renders a short subject and floors the share to one decimal", () => {
    expect(subjectCaption({ rank: 3, total: 17, side: "short", sharePercent: 12.34 })).toBe(
      "This whale · 3rd of 17 shorts · 12.3% of tracked short",
    );
  });

  test("labels a share below the floor", () => {
    expect(subjectCaption({ rank: 101, total: 240, side: "long", sharePercent: 0.4 })).toBe(
      "This whale · 101st of 240 longs · <1% of tracked long",
    );
  });

  test("labels an unknown share when the percent is absent", () => {
    expect(subjectCaption({ rank: 1, total: 1, side: "short", sharePercent: Number.NaN })).toBe(
      "This whale · 1st of 1 shorts · — of tracked short",
    );
  });
});
