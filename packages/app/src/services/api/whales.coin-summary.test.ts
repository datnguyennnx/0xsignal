/// <reference types="bun-types" />
import { afterEach, describe, expect, test } from "bun:test";
import type { WhaleCoinSummary } from "@0xsignal/shared";

import { ApiError } from "../../lib/api-error";
import { markBucket, queryKeys } from "../../lib/query-keys";
import { getCoinSummary } from "./whales";

const realFetch = globalThis.fetch;
const requests: string[] = [];

afterEach(() => {
  globalThis.fetch = realFetch;
  requests.length = 0;
});

const sampleSummary: WhaleCoinSummary = {
  coin: "BTC",
  fetchedAt: "2026-01-01T00:00:00.000Z",
  markPx: 61240.1,
  totals: {
    wallets: 2,
    positions: 3,
    long: { wallets: 1, positions: 2, notionalUsd: 100 },
    short: { wallets: 1, positions: 1, notionalUsd: 50 },
    missingLiquidationPx: 0,
  },
  ladderTruncated: { long: false, short: false },
  ladders: { long: [], short: [] },
  topPositions: [],
  subject: null,
};

const requestUrl = (input: RequestInfo | URL): string => {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.toString() : input.url;
};

const respondWith = (body: unknown, status = 200, statusText = "OK"): typeof fetch =>
  Object.assign(
    (input: RequestInfo | URL) => {
      requests.push(requestUrl(input));
      return Promise.resolve(new Response(JSON.stringify(body), { status, statusText }));
    },
    { preconnect: (_url: string | URL) => {} },
  );

const lastUrl = (): URL => new URL(requests.at(-1) ?? "", "http://localhost");

describe("getCoinSummary", () => {
  test("encodes coin, markPx, perSide and address into the query string", async () => {
    globalThis.fetch = respondWith({ data: sampleSummary });

    await getCoinSummary({
      coin: "kPEPE/USDC:0xabc & more",
      markPx: 61240.1,
      perSide: 5,
      address: "0xAbC123",
    });

    const url = lastUrl();
    expect(url.pathname).toBe("/api/whales/coin-summary");
    expect(url.searchParams.get("coin")).toBe("kPEPE/USDC:0xabc & more");
    expect(url.searchParams.get("markPx")).toBe("61240.1");
    expect(url.searchParams.get("perSide")).toBe("5");
    expect(url.searchParams.get("address")).toBe("0xAbC123");
    expect(requests[0]).toContain("coin=kPEPE%2FUSDC%3A0xabc");
  });

  test("omits markPx, perSide and address when absent or null", async () => {
    globalThis.fetch = respondWith({ data: sampleSummary });

    await getCoinSummary({ coin: "BTC" });
    const bare = lastUrl();
    expect(bare.searchParams.get("coin")).toBe("BTC");
    expect(bare.searchParams.has("markPx")).toBe(false);
    expect(bare.searchParams.has("perSide")).toBe(false);
    expect(bare.searchParams.has("address")).toBe(false);

    await getCoinSummary({ coin: "ETH", markPx: null });
    expect(lastUrl().searchParams.has("markPx")).toBe(false);
  });

  test("returns the summary payload unchanged", async () => {
    globalThis.fetch = respondWith({ data: sampleSummary });

    const summary = await getCoinSummary({ coin: "BTC" });

    expect(summary).toEqual(sampleSummary);
  });

  test("surfaces API errors like sibling calls", async () => {
    globalThis.fetch = respondWith({ error: "bad request" }, 400, "Bad Request");

    const error = await getCoinSummary({ coin: "BTC" }).catch((caught: unknown) => caught);

    expect(error instanceof ApiError).toBe(true);
    expect(error instanceof ApiError ? error.status : undefined).toBe(400);
  });
});

describe("markBucket", () => {
  test("groups adjacent ticks into one bucket", () => {
    expect(markBucket(61240.1)).toBe(markBucket(61241.2));
    expect(markBucket(61240.1)).toBe("61240");
    expect(markBucket(0.123441)).toBe(markBucket(0.123449));
  });

  test("splits distant ticks into different buckets", () => {
    expect(markBucket(61240.1)).not.toBe(markBucket(62000));
  });

  test("uses one sentinel for missing or unusable marks", () => {
    expect(markBucket(null)).toBe("na");
    expect(markBucket(undefined)).toBe("na");
    expect(markBucket(0)).toBe("na");
    expect(markBucket(Number.NaN)).toBe("na");
  });
});

describe("queryKeys.whales.coinSummary", () => {
  test("keeps a stable shape in argument order", () => {
    expect(queryKeys.whales.coinSummary("BTC", 61240.1, "0xabc")).toEqual([
      "whales",
      "coinSummary",
      "BTC",
      "61240",
      "0xabc",
    ]);
  });

  test("does not churn when the mark moves inside a bucket", () => {
    expect(queryKeys.whales.coinSummary("BTC", 61240.1, "0xabc")).toEqual(
      queryKeys.whales.coinSummary("BTC", 61241.2, "0xabc"),
    );
    expect(queryKeys.whales.coinSummary("BTC", 62000, "0xabc")).not.toEqual(
      queryKeys.whales.coinSummary("BTC", 61240.1, "0xabc"),
    );
  });

  test("pads an omitted address with a null sentinel", () => {
    expect(queryKeys.whales.coinSummary("BTC", null)).toEqual([
      "whales",
      "coinSummary",
      "BTC",
      "na",
      null,
    ]);
  });
});
