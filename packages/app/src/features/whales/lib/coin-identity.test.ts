/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { canonicalCoin, coinKey, sameCoin } from "./coin-identity";

describe("canonicalCoin", () => {
  test("preserves Hyperliquid's case-sensitive symbols", () => {
    expect(canonicalCoin("kPEPE")).toBe("kPEPE");
    expect(canonicalCoin("xyz:GOLD")).toBe("xyz:GOLD");
    expect(canonicalCoin("@166")).toBe("@166");
  });

  test("trims wire whitespace without changing the case", () => {
    expect(canonicalCoin("  BTC ")).toBe("BTC");
    expect(canonicalCoin(" btc ")).toBe("btc");
  });

  test("a blank symbol stays empty", () => {
    expect(canonicalCoin("   ")).toBe("");
  });
});

describe("coinKey", () => {
  test("matches the meta index's case-insensitive comparison", () => {
    expect(coinKey(" BTC ")).toBe("BTC");
    expect(coinKey("btc")).toBe("BTC");
    expect(coinKey("kpepe")).toBe("KPEPE");
    expect(coinKey("xyz:gold")).toBe("XYZ:GOLD");
  });

  test("delegates suffix stripping to the shared wire normalizer", () => {
    expect(coinKey(" btcusdt ")).toBe("BTC");
    expect(coinKey(" xyz:gold-usdt ")).toBe("XYZ:GOLD");
  });

  test("sameCoin only unifies symbols the meta lookup would unify", () => {
    expect(sameCoin("BTC", " btc ")).toBe(true);
    expect(sameCoin("kPEPE", "KPEPE")).toBe(true);
    expect(sameCoin("BTC", "ETH")).toBe(false);
  });
});
