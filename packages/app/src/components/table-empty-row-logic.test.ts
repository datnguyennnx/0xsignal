/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import type { AsyncState } from "@/lib/async-state";

import { type RowStatus, resolveRowStatus, toRowStatus } from "./table-empty-row-logic";

const PROJECTION: ReadonlyArray<readonly [AsyncState<unknown>, RowStatus]> = [
  [{ status: "idle" }, "empty"],
  [{ status: "loading" }, "loading"],
  [{ status: "loading", stale: [] }, "loading"],
  [{ status: "ready", data: [], stale: false }, "ready"],
  [{ status: "empty", reason: "first-use" }, "empty"],
  [{ status: "empty", reason: "no-results", stale: true }, "empty"],
  [{ status: "error", error: new Error("boom") }, "error"],
];

describe("toRowStatus", () => {
  test("projects every async state onto a status the table renders", () => {
    for (const [state, expected] of PROJECTION) {
      expect(toRowStatus(state)).toBe(expected);
    }
  });
});

describe("resolveRowStatus", () => {
  test("loading wins over a carried error and carried rows", () => {
    expect(resolveRowStatus({ isLoading: true, isError: true, rowCount: 2 })).toBe("loading");
    expect(resolveRowStatus({ isLoading: true, isError: false, rowCount: 2 })).toBe("loading");
  });

  test("error wins over carried rows", () => {
    expect(resolveRowStatus({ isLoading: false, isError: true, rowCount: 2 })).toBe("error");
  });

  test("settled rows are ready and settled emptiness is empty", () => {
    expect(resolveRowStatus({ isLoading: false, isError: false, rowCount: 2 })).toBe("ready");
    expect(resolveRowStatus({ isLoading: false, isError: false, rowCount: 0 })).toBe("empty");
  });
});
