/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { matchesCategoryTab } from "./trade-dropdown";

describe("category tab source", () => {
  test("prelaunch maps to the API preipo category", () => {
    const asset = { marketType: "perp" as const, isHip3: false, category: "preipo" };
    expect(matchesCategoryTab(asset, "prelaunch")).toBe(true);
  });
});
