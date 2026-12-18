/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import {
  getEffectiveNSigFigs,
  hasRenderableBook,
  shouldApplyInitialPrecisionSync,
} from "./orderbook-widget-shared";

describe("hasRenderableBook", () => {
  test("renders nothing before the first frame arrives", () => {
    expect(hasRenderableBook(undefined)).toBe(false);
  });

  test("renders a book with only bid levels", () => {
    expect(hasRenderableBook({ bids: [1], asks: [] })).toBe(true);
  });

  test("renders a book with only ask levels", () => {
    expect(hasRenderableBook({ bids: [], asks: [1] })).toBe(true);
  });

  test("reports an empty book only when both sides are empty", () => {
    expect(hasRenderableBook({ bids: [], asks: [] })).toBe(false);
  });
});

describe("symbol identity", () => {
  const options = [{ value: 2 }, { value: 3 }];

  test("matches user precision across equivalent symbol spellings", () => {
    const scaling = { symbol: " btc ", value: 3 };

    expect(getEffectiveNSigFigs(scaling, "BTC", options)).toBe(3);
    expect(
      shouldApplyInitialPrecisionSync({
        symbol: "BTC",
        userPriceScaling: scaling,
        hasSyncedForSymbol: false,
        userInteracted: false,
      }),
    ).toBe(false);
  });

  test("falls back to the default option for another symbol", () => {
    expect(getEffectiveNSigFigs({ symbol: "BTC", value: 3 }, "ETH", options)).toBe(2);
    expect(getEffectiveNSigFigs(null, "BTC", options)).toBe(2);
  });

  test("keeps synchronization pending when the user has not selected scaling", () => {
    expect(
      shouldApplyInitialPrecisionSync({
        symbol: "BTC",
        userPriceScaling: null,
        hasSyncedForSymbol: false,
        userInteracted: false,
      }),
    ).toBe(true);
  });
});
