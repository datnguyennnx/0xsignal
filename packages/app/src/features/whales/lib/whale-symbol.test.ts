/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { normalizeWhaleSymbol, resolveWhaleSymbol } from "./whale-symbol";

describe("normalizeWhaleSymbol", () => {
  test("uppercases and strips every whitespace run", () => {
    expect(normalizeWhaleSymbol("btc")).toBe("BTC");
    expect(normalizeWhaleSymbol("  b t c \n")).toBe("BTC");
  });

  test("preserves punctuation that distinguishes a builder id", () => {
    expect(normalizeWhaleSymbol("xyz:GOLD")).toBe("XYZ:GOLD");
  });
});

describe("resolveWhaleSymbol", () => {
  test("returns the known symbol's canonical casing", () => {
    expect(resolveWhaleSymbol("kpepe", ["BTC", "kPEPE"])).toBe("kPEPE");
  });

  test("falls back to the normalized input when nothing matches", () => {
    expect(resolveWhaleSymbol("sol", ["BTC"])).toBe("SOL");
  });

  test("collapses blank input to nothing", () => {
    expect(resolveWhaleSymbol("   ", ["BTC"])).toBe("");
  });
});
