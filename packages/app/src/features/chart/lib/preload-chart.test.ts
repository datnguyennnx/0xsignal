/// <reference types="bun-types" />
import "../../../../test/setup";
import { describe, expect, test } from "bun:test";

import { preloadChartChunk } from "./preload-chart";

describe("preloadChartChunk", () => {
  test("reuses one module promise across repeated intent warmups", async () => {
    const first = preloadChartChunk();
    const second = preloadChartChunk();

    expect(second).toBe(first);
    const chartModule = await first;
    expect(typeof chartModule.TradingChart).toBe("function");
  });
});
