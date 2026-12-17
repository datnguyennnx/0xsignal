/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import type { AggregatedMarket } from "@0xsignal/shared";
import type { UpdateLeverageAction } from "@0xsignal/sdk-hyperliquid/exchange";

import { buildAssetIndexMap, resolveAssetIndex } from "./asset-index";

const market = (
  coin: string,
  assetId: number,
  overrides: Partial<AggregatedMarket> = {},
): AggregatedMarket => ({
  coin,
  rawCoin: coin,
  displaySymbol: `${coin}-USD`,
  dexPrefix: null,
  isHip3: false,
  quoteCurrency: "USD",
  name: coin,
  category: "crypto",
  displayCategory: "Crypto",
  isDelisted: false,
  dex: "HYPERLIQUID",
  assetId,
  marketType: "perp",
  markPx: "0",
  prevDayPx: "0",
  openInterest: "0",
  funding: "0",
  dayNtlVlm: "0",
  maxLeverage: 50,
  szDecimals: 4,
  ...overrides,
});

const CANONICAL_BTC = market("BTC", 0, { markPx: "45018", prevDayPx: "45000" });
const ETH = market("ETH", 1);
const DELISTED_BUILDER_BTC = [
  market("BTC", 120009, {
    rawCoin: "flx:BTC",
    dexPrefix: "flx",
    isHip3: true,
    isDelisted: true,
    markPx: "70000",
    prevDayPx: "70000",
  }),
  market("BTC", 140000, {
    rawCoin: "hyna:BTC",
    dexPrefix: "hyna",
    isHip3: true,
    isDelisted: true,
    markPx: "70000",
    prevDayPx: "70000",
  }),
  market("BTC", 170013, {
    rawCoin: "cash:BTC",
    dexPrefix: "cash",
    isHip3: true,
    isDelisted: true,
    markPx: "70000",
    prevDayPx: "70000",
  }),
];

const map = buildAssetIndexMap([market("BTC", 0), market("ETH", 1)]);

describe("asset index resolution", () => {
  test("resolves a non-BTC symbol to its real index", () => {
    expect(resolveAssetIndex(map, "ETH")).toBe(1);
  });

  test("the signed updateLeverage action carries that index, never BTC's 0", () => {
    const index = Number(resolveAssetIndex(map, "ETH"));
    const action: UpdateLeverageAction = { asset: index, isCross: true, leverage: 10 };
    expect(index).toBe(1);
    expect(action.asset).toBe(1);
    expect(action.asset).not.toBe(0);
  });

  test("unknown symbols resolve to null instead of defaulting to BTC", () => {
    expect(resolveAssetIndex(map, "SOL")).toBeNull();
  });
});

describe("canonical duplicate resolution", () => {
  const markets = [CANONICAL_BTC, ETH, ...DELISTED_BUILDER_BTC];

  test("keeps the canonical main BTC asset on the bare key", () => {
    const index = buildAssetIndexMap(markets);

    expect(index.get("BTC")).toBe(0);
    expect(index.get("ETH")).toBe(1);
    expect(resolveAssetIndex(index, "BTC")).toBe(0);
    expect(resolveAssetIndex(index, "ETH")).toBe(1);
  });

  test("keeps explicitly addressed builder rawCoins mapped to their own assets", () => {
    const index = buildAssetIndexMap(markets);

    expect(index.get("FLX:BTC")).toBe(120009);
    expect(index.get("HYNA:BTC")).toBe(140000);
    expect(index.get("CASH:BTC")).toBe(170013);
    expect(resolveAssetIndex(index, "cash:BTC")).toBe(170013);
  });

  test("resolves the canonical main BTC regardless of input order", () => {
    const reversed = buildAssetIndexMap([...markets].reverse());

    expect(reversed.get("BTC")).toBe(0);
    expect(reversed.get("CASH:BTC")).toBe(170013);
  });

  test("keeps a perp over a spot sharing the same bare coin", () => {
    const spot = market("BTC", 101, {
      rawCoin: "BTC/USDC",
      name: "@1",
      marketType: "spot",
    });

    for (const order of [
      [spot, CANONICAL_BTC],
      [CANONICAL_BTC, spot],
    ]) {
      const index = buildAssetIndexMap(order);
      expect(index.get("BTC")).toBe(0);
      expect(index.get("BTC/USDC")).toBe(101);
    }
  });
});
