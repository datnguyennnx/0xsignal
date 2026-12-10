import { describe, expect, test } from "bun:test";
import {
  decodeBookFrame,
  toCandleParams,
  toL2BookParams,
  toMarketFrame,
  toTradesParams,
} from "./hl-wire";

const levels: [unknown[], unknown[]] = [
  [{ px: "100", sz: "2", n: 1 }],
  [{ px: "101", sz: "3", n: 2 }],
];

describe("direct channel decode", () => {
  test("allMids yields the mid map and no meta", () => {
    expect(toMarketFrame({ channel: "allMids" }, "", { mids: { BTC: "1" } })).toEqual({
      data: { BTC: "1" },
      meta: undefined,
    });
    expect(toMarketFrame({ channel: "allMids" }, "", { mids: [] })).toBeNull();
  });

  test("l2Book yields a full snapshot with precision, time, and degraded legs", () => {
    expect(
      toMarketFrame({ channel: "l2Book", symbol: "@7", nSigFigs: 5 }, "PURR/USDC", {
        levels,
        time: 42,
        degraded: ["fast", "slow"],
      }),
    ).toEqual({
      data: { type: "snapshot", levels, time: 42, degraded: ["fast", "slow"] },
      meta: { coin: "PURR/USDC", nSigFigs: 5 },
    });

    expect(toMarketFrame({ channel: "l2Book", symbol: "BTC" }, "BTC", { levels })).toEqual({
      data: { type: "snapshot", levels },
      meta: { coin: "BTC" },
    });

    expect(
      toMarketFrame({ channel: "l2Book", symbol: "BTC" }, "BTC", {
        levels,
        degraded: ["fast", "bogus"],
        time: Number.NaN,
      }),
    ).toEqual({ data: { type: "snapshot", levels }, meta: { coin: "BTC" } });
  });

  test("l2Book ignores frames without a level pair", () => {
    expect(
      toMarketFrame({ channel: "l2Book", symbol: "BTC" }, "BTC", { levels: [[], []] }),
    ).toEqual({
      data: { type: "snapshot", levels: [[], []] },
      meta: { coin: "BTC" },
    });
    expect(
      toMarketFrame({ channel: "l2Book", symbol: "BTC" }, "BTC", { levels: [[], null] }),
    ).toBeNull();
    expect(toMarketFrame({ channel: "l2Book", symbol: "BTC" }, "BTC", null)).toBeNull();
  });

  test("candle normalizes an array and a single bar", () => {
    const bar = { t: 1_700_000_000_000, o: "1", h: "3", l: "0.5", c: "2", v: "10" };
    const expected = { time: 1_700_000_000, open: 1, high: 3, low: 0.5, close: 2, volume: 10 };

    expect(
      toMarketFrame({ channel: "candle", symbol: "BTC", interval: "5m" }, "BTC", [bar]),
    ).toEqual({ data: [expected], meta: { coin: "BTC", interval: "5m" } });

    expect(toMarketFrame({ channel: "candle", symbol: "BTC" }, "BTC", bar)).toEqual({
      data: [expected],
      meta: { coin: "BTC" },
    });

    expect(toMarketFrame({ channel: "candle", symbol: "BTC" }, "BTC", {})).toBeNull();
  });

  test("trades keeps the whole batch and tags the frame coin", () => {
    const batch = [
      {
        coin: "BTC",
        side: "B",
        px: "1",
        sz: "2",
        hash: "0x1",
        time: 1,
        tid: 1,
        users: ["a", "b"],
      },
    ];

    expect(toMarketFrame({ channel: "trades", symbol: "BTC" }, "BTC", batch)).toEqual({
      data: batch,
      meta: { coin: "BTC" },
    });
    expect(toMarketFrame({ channel: "trades", symbol: "BTC" }, "BTC", {})).toBeNull();
  });

  test("a direct book event decodes to a snapshot with time and degraded legs", () => {
    expect(decodeBookFrame({ levels, time: 7, degraded: ["slow"] })).toEqual({
      levels,
      time: 7,
      degraded: ["slow"],
    });
    expect(decodeBookFrame({ levels: [[], null], time: 7 })).toBeNull();
  });
});

describe("direct subscribe payloads", () => {
  test("l2Book carries precision only when requested", () => {
    expect(toL2BookParams("ETH", 3)).toEqual({ coin: "ETH", nSigFigs: 3 });
    expect(toL2BookParams("ETH", null)).toEqual({ coin: "ETH" });
    expect(toL2BookParams("ETH", undefined)).toEqual({ coin: "ETH" });
  });

  test("candle defaults to 1h and keeps an explicit interval", () => {
    expect(toCandleParams("BTC", undefined)).toEqual({ coin: "BTC", interval: "1h" });
    expect(toCandleParams("BTC", "5m")).toEqual({ coin: "BTC", interval: "5m" });
  });

  test("trades sends the resolved coin", () => {
    expect(toTradesParams("@107")).toEqual({ coin: "@107" });
  });
});
