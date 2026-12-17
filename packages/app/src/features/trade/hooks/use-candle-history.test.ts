/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";

import { ApiError } from "../../../lib/api-error";
import {
  HL_INFO_URL,
  jsonResponse as jsonResponseWithHeaders,
  market,
  stubFetch,
} from "../../../test/fixtures";
import { setCoinIndexLoader } from "../lib/hl-market-stream";
import { fetchByRange, fetchHistorical, useCandleHistory } from "./use-candle-history";

const realFetch = globalThis.fetch;

afterEach(() => {
  cleanup();
  globalThis.fetch = realFetch;
});

const jsonResponse = (body: unknown, status: number, statusText: string): Response =>
  new Response(JSON.stringify(body), {
    status,
    statusText,
    headers: { "Content-Type": "application/json" },
  });

const respondWith = (body: unknown, status: number, statusText: string): typeof fetch =>
  Object.assign(() => Promise.resolve(jsonResponse(body, status, statusText)), {
    preconnect: (_url: string | URL) => {},
  });

const capture = async (promise: Promise<unknown>): Promise<unknown> => {
  try {
    await promise;
    return undefined;
  } catch (error) {
    return error;
  }
};

const statusOf = (error: unknown): number | undefined =>
  error instanceof ApiError ? error.status : undefined;

describe("fetchHistorical", () => {
  test("resolves to an empty array for a genuinely empty window", async () => {
    globalThis.fetch = respondWith([], 200, "OK");

    expect(await fetchHistorical("BTC", "1h", 200)).toEqual([]);
  });

  test("rejects on failure so the chart can tell it apart from an empty window", async () => {
    globalThis.fetch = respondWith(
      { error: "candle store unavailable" },
      503,
      "Service Unavailable",
    );

    const error = await capture(fetchHistorical("BTC", "1h", 200));

    expect(error instanceof ApiError).toBe(true);
    expect(statusOf(error)).toBe(503);
  });
});

describe("fetchHistorical raw coin identity", () => {
  test("cold-index perps call candleSnapshot with the exact raw coin", async () => {
    setCoinIndexLoader(() => new Promise<never>(() => {}));
    try {
      const calls = stubFetch(() => jsonResponseWithHeaders([]));

      await fetchHistorical("kPEPE", "1h", 200);
      await fetchHistorical(" xyz:GOLD ", "1h", 200);

      const requestedCoins = calls
        .filter((call) => call.url.startsWith(HL_INFO_URL))
        .map((call) => (call.body as { req?: { coin?: string } } | null)?.req?.coin);
      expect(requestedCoins).toEqual(["kPEPE", "xyz:GOLD"]);
    } finally {
      setCoinIndexLoader(null);
    }
  });
});

describe("useCandleHistory placeholder data", () => {
  test("does not keep previous data when the query limit changes", async () => {
    setCoinIndexLoader(() => Promise.resolve([market()]));
    try {
      const candle = {
        t: 1_700_000_000_000,
        T: 1_700_000_300_000,
        s: "BTC",
        i: "1h",
        o: "1",
        c: "2",
        h: "3",
        l: "0.5",
        v: "10",
        n: 3,
      };
      globalThis.fetch = respondWith([candle], 200, "OK");
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const wrapper = ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children);
      const { result, rerender } = renderHook(
        ({ limit }: { limit: number }) => useCandleHistory("BTC", "1h", limit),
        { initialProps: { limit: 250 }, wrapper },
      );

      await waitFor(() => {
        expect(result.current.data).toHaveLength(1);
      });

      globalThis.fetch = Object.assign(() => new Promise<Response>(() => {}), {
        preconnect: (_url: string | URL) => {},
      });
      rerender({ limit: 48 });

      expect(result.current.data).toBeUndefined();
    } finally {
      setCoinIndexLoader(null);
    }
  });
});

describe("fetchHistorical fallback laziness", () => {
  test("a successful direct load issues no /candles/recent request", async () => {
    setCoinIndexLoader(() => Promise.resolve([market()]));
    try {
      const calls = stubFetch(() =>
        jsonResponseWithHeaders([
          {
            t: 1_700_000_000_000,
            T: 1_700_000_300_000,
            s: "BTC",
            i: "1h",
            o: "1",
            c: "2",
            h: "3",
            l: "0.5",
            v: "10",
            n: 3,
          },
        ]),
      );

      expect(await fetchHistorical("BTC", "1h", 200)).toHaveLength(1);
      expect(calls.filter((call) => call.url.startsWith(HL_INFO_URL))).toHaveLength(1);
      expect(calls.some((call) => call.url.includes("/candles/recent"))).toBe(false);
    } finally {
      setCoinIndexLoader(null);
    }
  });
});

describe("fetchByRange", () => {
  test("rejects on failure instead of resolving to an empty page", async () => {
    globalThis.fetch = respondWith({ error: "boom" }, 500, "Internal Server Error");

    const error = await capture(fetchByRange("BTC", "1h", 0, 1));

    expect(error instanceof ApiError).toBe(true);
    expect(statusOf(error)).toBe(500);
  });
});
