/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { market } from "../../../test/fixtures";

import { deriveChange24h, resolveHeaderPrice, resolveMidKey } from "../lib/coin-models";

describe("resolveMidKey", () => {
  test("keys a builder perp by rawCoin, not the bare ticker", () => {
    const asset = market({
      coin: "GOLD",
      rawCoin: "xyz:GOLD",
      name: "GOLD",
      dexPrefix: "xyz",
    });

    expect(resolveMidKey(asset)).toBe("xyz:GOLD");
  });

  test("keys a spot pair by name, not its display pair", () => {
    const asset = market({
      marketType: "spot",
      coin: "PURR",
      rawCoin: "PURR-USDC",
      name: "@166",
    });

    expect(resolveMidKey(asset)).toBe("@166");
  });

  test("yields an empty key when the asset is missing", () => {
    expect(resolveMidKey(undefined)).toBe("");
  });
});

describe("deriveChange24h", () => {
  test("uses the previous-day price, never the 48h candle window", () => {
    expect(deriveChange24h(59_208, 60_367)).toBeCloseTo(-1.92, 2);
  });

  test("keeps a gain positive", () => {
    expect(deriveChange24h(110, 100)).toBeCloseTo(10);
  });

  test("is null without a live price, so no candle fallback can fill it", () => {
    expect(deriveChange24h(null, 60_367)).toBeNull();
    expect(deriveChange24h(Number.NaN, 60_367)).toBeNull();
    expect(deriveChange24h(0, 60_367)).toBeNull();
    expect(deriveChange24h(-1, 60_367)).toBeNull();
  });

  test("is null when the previous-day price is missing or unusable", () => {
    expect(deriveChange24h(59_208, null)).toBeNull();
    expect(deriveChange24h(59_208, 0)).toBeNull();
    expect(deriveChange24h(59_208, -1)).toBeNull();
    expect(deriveChange24h(59_208, Number.NaN)).toBeNull();
  });
});

describe("resolveHeaderPrice", () => {
  test("the live mid outranks the live WS mark", () => {
    expect(resolveHeaderPrice(59_208, 70_500)).toBe(59_208);
  });

  test("the live WS mark is used when the live mid is absent", () => {
    expect(resolveHeaderPrice(null, 70_500)).toBe(70_500);
  });

  test("is null without a live quote even when stale values are unavailable to it", () => {
    expect(resolveHeaderPrice(null)).toBeNull();
    expect(resolveHeaderPrice(null, null)).toBeNull();
  });

  test("skips unusable live values", () => {
    expect(resolveHeaderPrice(null, 0)).toBeNull();
    expect(resolveHeaderPrice(null, Number.NaN)).toBeNull();
    expect(resolveHeaderPrice(0, 70_500)).toBe(70_500);
    expect(resolveHeaderPrice(Number.NaN, null)).toBeNull();
  });
});
