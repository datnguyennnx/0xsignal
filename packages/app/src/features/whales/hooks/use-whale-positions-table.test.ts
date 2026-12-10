/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { position } from "../../../test/fixtures";
import {
  DEFAULT_WHALE_FILTERS,
  type WhalePositionFilters,
} from "../components/whale-filter-defaults";
import { deriveWhalePositionRows } from "./use-whale-positions-table";

const filters = (overrides: Partial<WhalePositionFilters> = {}): WhalePositionFilters => ({
  ...DEFAULT_WHALE_FILTERS,
  ...overrides,
});

describe("deriveWhalePositionRows", () => {
  test("returns no rows for an empty result", () => {
    expect(deriveWhalePositionRows([], filters())).toEqual([]);
  });

  test("keeps only rows whose symbol matches after normalization", () => {
    const rows = [position({ coin: "BTC" }), position({ coin: "ETH" }), position({ coin: "btc" })];

    expect(deriveWhalePositionRows(rows, filters({ symbol: " btc " }))).toEqual([rows[0], rows[2]]);
  });

  test("keeps only rows on the filtered side", () => {
    const long = position({ side: "buy" });
    const short = position({ side: "sell" });

    expect(deriveWhalePositionRows([long, short], filters({ side: "sell" }))).toEqual([short]);
    expect(deriveWhalePositionRows([long, short], filters({ side: "buy" }))).toEqual([long]);
  });

  test("orders by the active column, descending by default and ascending on request", () => {
    const rows = [
      position({ notionalUsd: 200 }),
      position({ notionalUsd: 500 }),
      position({ notionalUsd: 100 }),
    ];
    const notionals = (direction: "asc" | "desc"): number[] =>
      deriveWhalePositionRows(rows, filters({ sort: "notional" }), direction).map(
        (row) => row.notionalUsd,
      );

    expect(notionals("desc")).toEqual([500, 200, 100]);
    expect(notionals("asc")).toEqual([100, 200, 500]);
  });
});
