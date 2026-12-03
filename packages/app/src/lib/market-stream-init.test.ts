/// <reference types="bun-types" />
import { afterAll, beforeEach, describe, expect, test } from "bun:test";

import type { BrowserMarketStreamClient } from "@/features/trade/lib/hl-market-stream";
import { useMarketDataStore } from "@/stores/use-market-data-store";

import { ensureMarketStreamClient } from "./market-stream-init";

const client = {
  getStatus: () => ({ source: "backend", state: "connecting" }),
  subscribe: () => Promise.reject(new Error("unused")),
} as unknown as BrowserMarketStreamClient;

const originalInitialize = useMarketDataStore.getState().initializeStreamClient;

let initializeCalls = 0;
let failure: Error | null = null;

const initialize = (): BrowserMarketStreamClient => {
  initializeCalls += 1;
  if (failure !== null) {
    const error = failure;
    failure = null;
    throw error;
  }
  useMarketDataStore.setState({ marketStreamClient: client });
  return client;
};

beforeEach(() => {
  initializeCalls = 0;
  failure = null;
  useMarketDataStore.setState({
    marketStreamClient: null,
    initializeStreamClient: initialize,
  });
});

afterAll(() => {
  useMarketDataStore.setState({
    marketStreamClient: null,
    initializeStreamClient: originalInitialize,
  });
});

describe("ensureMarketStreamClient", () => {
  test("boots the shared client on the first call", () => {
    expect(ensureMarketStreamClient()).toBe(client);
    expect(initializeCalls).toBe(1);
    expect(useMarketDataStore.getState().marketStreamClient).toBe(client);
  });

  test("reuses the store singleton without calling the action again", () => {
    ensureMarketStreamClient();

    expect(ensureMarketStreamClient()).toBe(client);
    expect(initializeCalls).toBe(1);
  });

  test("a failed init leaves the guard open so the next call retries", () => {
    failure = new Error("socket unavailable");

    expect(() => ensureMarketStreamClient()).toThrow("socket unavailable");
    expect(useMarketDataStore.getState().marketStreamClient).toBeNull();

    expect(ensureMarketStreamClient()).toBe(client);
    expect(initializeCalls).toBe(2);
  });
});
