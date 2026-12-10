/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import {
  QUOTE_ASSET,
  decodeCandleKey,
  encodeCandleKey,
  isQuoteAsset,
  isSpot,
  parseInstrument,
  parsePriceSubject,
  priceSubject,
} from "./instrument";

describe("parseInstrument", () => {
  test("a perp carries the settlement quote", () => {
    expect(parseInstrument("btcusdt")).toEqual({
      kind: "perp",
      base: "BTC",
      quote: QUOTE_ASSET,
      symbol: "BTC",
    });
  });

  test("a HIP-3 perp keeps its dex prefix", () => {
    expect(parseInstrument("xyz:YEETI")).toEqual({
      kind: "perp",
      base: "xyz:YEETI",
      quote: QUOTE_ASSET,
      symbol: "xyz:YEETI",
    });
  });

  test("a spot pair splits base and quote", () => {
    expect(parseInstrument("PURR/USDC")).toEqual({
      kind: "spot",
      base: "PURR",
      quote: "USDC",
      symbol: "PURR/USDC",
    });
  });
});

describe("isSpot", () => {
  test("reads a symbol or a market row", () => {
    expect(isSpot("PURR/USDC")).toBe(true);
    expect(isSpot("BTC")).toBe(false);
    expect(isSpot({ marketType: "spot" })).toBe(true);
    expect(isSpot({ marketType: "perp" })).toBe(false);
  });
});

describe("candle keys", () => {
  test("round-trips a HIP-3 symbol exactly", () => {
    const key = encodeCandleKey("xyz:YEETI", "1m");
    expect(key).toBe("xyz:YEETI:1m");
    expect(decodeCandleKey(key)).toEqual({ symbol: "xyz:YEETI", interval: "1m" });
  });

  test("round-trips a symbol whose last segment is an interval", () => {
    const key = encodeCandleKey("dex:1m", "1h");
    expect(decodeCandleKey(key)).toEqual({ symbol: "dex:1m", interval: "1h" });
  });

  test("rejects a key without both parts", () => {
    expect(decodeCandleKey("BTC")).toBeNull();
    expect(decodeCandleKey(":1m")).toBeNull();
    expect(decodeCandleKey("BTC:")).toBeNull();
  });
});

describe("price subjects", () => {
  test("builds and parses one prefix", () => {
    expect(priceSubject("xyz:YEETI")).toBe("price:xyz:YEETI");
    expect(parsePriceSubject("price:xyz:YEETI")).toBe("xyz:YEETI");
    expect(parsePriceSubject("calendar:USD")).toBeNull();
  });
});

describe("quote asset", () => {
  test("matches the settlement currency case-insensitively", () => {
    expect(isQuoteAsset("USDC")).toBe(true);
    expect(isQuoteAsset("usdc")).toBe(true);
    expect(isQuoteAsset("USDT")).toBe(false);
  });
});
