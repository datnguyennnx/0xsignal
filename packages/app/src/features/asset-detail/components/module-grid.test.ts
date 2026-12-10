/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import type { LayoutItem } from "@/core/grid/types";
import { GRID_COLS, INITIAL_LAYOUT } from "@/core/grid/constants";
import { moduleColumnsAt, moduleSpanAt, TRADE_MODULES, type ModuleSize } from "./module-grid";

const area = (size: { readonly cols: number; readonly rows: number }): number =>
  size.cols * size.rows;

const itemArea = (item: LayoutItem): number => item.w * item.h;

const intersection = (a: LayoutItem, b: LayoutItem): number => {
  const width = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return Math.max(0, width) * Math.max(0, height);
};

describe("trade module sizes", () => {
  test("sizes stats 2×1, chart 2×2, book 1×1, form 1×1, and bottom 2×1", () => {
    expect(TRADE_MODULES.stats).toEqual({ cols: 2, rows: 1 });
    expect(TRADE_MODULES.chart).toEqual({ cols: 2, rows: 2 });
    expect(TRADE_MODULES.book).toEqual({ cols: 1, rows: 1 });
    expect(TRADE_MODULES.form).toEqual({ cols: 1, rows: 1 });
    expect(TRADE_MODULES.bottom).toEqual({ cols: 2, rows: 1 });
  });

  test("keeps the chart larger than every secondary module", () => {
    const chart = TRADE_MODULES.chart;

    for (const id of ["stats", "book", "form", "bottom"]) {
      expect(area(chart)).toBeGreaterThan(area(TRADE_MODULES[id] as ModuleSize));
    }
  });

  test("collapses every module to one span at 390", () => {
    expect(moduleColumnsAt(390)).toBe(1);
    for (const size of Object.values(TRADE_MODULES)) {
      expect(moduleSpanAt(size, 390)).toBe(1);
    }
  });

  test("pairs the 1×1 modules two-up at 1024", () => {
    expect(moduleColumnsAt(1024)).toBe(2);
    expect(moduleSpanAt(TRADE_MODULES.stats as ModuleSize, 1024)).toBe(2);
    expect(moduleSpanAt(TRADE_MODULES.chart as ModuleSize, 1024)).toBe(2);
    expect(moduleSpanAt(TRADE_MODULES.book as ModuleSize, 1024)).toBe(1);
    expect(moduleSpanAt(TRADE_MODULES.form as ModuleSize, 1024)).toBe(1);
    expect(moduleSpanAt(TRADE_MODULES.bottom as ModuleSize, 1024)).toBe(2);
    expect(
      moduleSpanAt(TRADE_MODULES.book as ModuleSize, 1024) +
        moduleSpanAt(TRADE_MODULES.form as ModuleSize, 1024),
    ).toBe(2);
  });
});

describe("engine layout", () => {
  test("keeps the initial layout inside the grid and pairwise disjoint", () => {
    for (const item of INITIAL_LAYOUT) {
      expect(item.x).toBeGreaterThanOrEqual(0);
      expect(item.y).toBeGreaterThanOrEqual(0);
      expect(item.x + item.w).toBeLessThanOrEqual(GRID_COLS);
    }

    for (let left = 0; left < INITIAL_LAYOUT.length; left += 1) {
      for (let right = left + 1; right < INITIAL_LAYOUT.length; right += 1) {
        expect(intersection(INITIAL_LAYOUT[left]!, INITIAL_LAYOUT[right]!)).toBe(0);
      }
    }
  });

  test("keeps the chart the largest panel in the engine layout", () => {
    const chart = INITIAL_LAYOUT.find((item) => item.i === "chart");
    expect(chart).toBeDefined();

    for (const other of INITIAL_LAYOUT.filter((item) => item.i !== "chart")) {
      expect(itemArea(chart!)).toBeGreaterThan(itemArea(other));
    }
  });
});
