/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { market } from "../../../test/fixtures";

import { deriveChange24h, resolveHeaderPrice, resolveMidKey } from "../hooks/use-coin-asset";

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

  test("is null without a live mid, so no candle fallback can fill it", () => {
    expect(deriveChange24h(null, 60_367)).toBeNull();
    expect(deriveChange24h(Number.NaN, 60_367)).toBeNull();
  });

  test("is null when the previous-day price is missing or unusable", () => {
    expect(deriveChange24h(59_208, null)).toBeNull();
    expect(deriveChange24h(59_208, 0)).toBeNull();
    expect(deriveChange24h(59_208, -1)).toBeNull();
    expect(deriveChange24h(59_208, Number.NaN)).toBeNull();
  });
});

describe("resolveHeaderPrice", () => {
  test("the live mid outranks every fallback", () => {
    expect(resolveHeaderPrice(59_208, 59_000, 70_000)).toBe(59_208);
  });

  test("a candle close outranks the frozen meta mark", () => {
    expect(resolveHeaderPrice(null, 59_000, 70_000)).toBe(59_000);
  });

  test("the meta mark is the last resort", () => {
    expect(resolveHeaderPrice(null, null, 70_000)).toBe(70_000);
  });

  test("skips unusable values and renders no price when everything is absent", () => {
    expect(resolveHeaderPrice(0, Number.NaN, null)).toBeNull();
    expect(resolveHeaderPrice(null, null, null)).toBeNull();
  });
});
