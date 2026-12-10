/// <reference types="bun-types" />
import { afterEach, describe, expect, mock, test } from "bun:test";
import type { AggregatedMarket } from "@0xsignal/shared";

import { stubModule } from "../../../../test/isolate";

import * as marketModule from "@/services/api/market";

const market = (rawCoin: string, name: string): AggregatedMarket => ({
  coin: rawCoin,
  rawCoin,
  displaySymbol: rawCoin,
  dexPrefix: null,
  isHip3: false,
  quoteCurrency: "USD",
  name,
  category: "spot",
  displayCategory: "spot",
  isDelisted: false,
  dex: "main",
  assetId: 0,
  marketType: "spot",
  markPx: "0",
  prevDayPx: "0",
  openInterest: "0",
  funding: "0",
  dayNtlVlm: "0",
  maxLeverage: 1,
  szDecimals: 2,
});

const { resolveHlCoin, setCoinIndexLoader } = await import("./hl-market-stream");

const INDEX_WINDOW_MS = 50;

const neverResolves = () => new Promise<never>(() => {});

const raceIndexWindow = <T>(promise: Promise<T>): Promise<T | "timeout"> =>
  Promise.race([
    promise,
    new Promise<"timeout">((resolve) => {
      setTimeout(() => resolve("timeout"), INDEX_WINDOW_MS);
    }),
  ]);

const stubs: Array<{ restore(): void }> = [];

afterEach(() => {
  setCoinIndexLoader(null);
  for (const stub of stubs.splice(0)) stub.restore();
  mock.restore();
});

describe("perp fast path before the markets index arrives", () => {
  test("a perp resolves while the index loader never settles", async () => {
    setCoinIndexLoader(neverResolves);

    expect(await raceIndexWindow(resolveHlCoin("BTC"))).toBe("BTC");
  });

  test("spot waits for the index instead of resolving early", async () => {
    const loader: { release: ((markets: AggregatedMarket[]) => void) | null } = { release: null };
    setCoinIndexLoader(
      () =>
        new Promise<AggregatedMarket[]>((resolve) => {
          loader.release = resolve;
        }),
    );

    const resolution = resolveHlCoin("PURR/USDC");
    const pending = await Promise.race([resolution, Promise.resolve("pending")]);
    expect(pending).toBe("pending");

    if (loader.release === null) throw new Error("expected the index loader to be called");
    loader.release([market("PURR/USDC", "@107")]);

    expect(await resolution).toBe("@107");
  });
});

describe("coin index loader seam", () => {
  test("an injected loader supplies the index and the network is not touched", async () => {
    stubs.push(
      stubModule(marketModule, () => ({
        getMarkets: () => Promise.reject(new Error("network must not be used")),
      })),
    );
    let loaderCalls = 0;
    setCoinIndexLoader(() => {
      loaderCalls += 1;
      return Promise.resolve([market("BTC", "BTC")]);
    });

    const coin = await resolveHlCoin("BTC");
    expect(coin).toBe("BTC");
    expect(loaderCalls).toBe(1);
  });

  test("with no loader injected the fallback resolves the coin through getMarkets", async () => {
    stubs.push(
      stubModule(marketModule, () => ({
        getMarkets: () => Promise.resolve([market("AAA", "AAA")]),
      })),
    );
    setCoinIndexLoader(null);

    const coin = await resolveHlCoin("AAA");
    expect(coin).toBe("AAA");
  });
});
