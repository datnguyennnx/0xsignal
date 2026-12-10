/// <reference types="bun-types" />
import { afterAll, beforeEach, describe, expect, test } from "bun:test";

import type { MarketStreamFactory, MarketStreamPort } from "@/core/market-stream-port";
import { useMarketDataStore } from "@/stores/use-market-data-store";

import { createMarketStreamBoot } from "./market-stream-init";

const client = {
  getStatus: () => ({ source: "backend", state: "connecting", reason: null }),
  subscribe: () => Promise.reject(new Error("unused")),
} as unknown as MarketStreamPort;

const store = {
  getClient: () => useMarketDataStore.getState().marketStreamClient,
  register: (factory: MarketStreamFactory) =>
    useMarketDataStore.getState().registerMarketStreamFactory(factory),
  initialize: () => useMarketDataStore.getState().initializeStreamClient(),
};

let factoryCalls = 0;
let failure: Error | null = null;

const factory: MarketStreamFactory = () => {
  factoryCalls += 1;
  if (failure !== null) {
    const error = failure;
    failure = null;
    throw error;
  }
  return client;
};

const ensureMarketStreamClient = createMarketStreamBoot(store, factory);

beforeEach(() => {
  factoryCalls = 0;
  failure = null;
  useMarketDataStore.setState({
    marketStreamClient: null,
    marketStreamFactory: null,
  });
});

afterAll(() => {
  useMarketDataStore.setState({
    marketStreamClient: null,
    marketStreamFactory: null,
  });
});

describe("ensureMarketStreamClient", () => {
  test("boots the shared client on the first call", () => {
    expect(ensureMarketStreamClient()).toBe(client);
    expect(factoryCalls).toBe(1);
    expect(useMarketDataStore.getState().marketStreamClient).toBe(client);
    expect(useMarketDataStore.getState().marketStreamFactory).toBe(factory);
  });

  test("reuses the store singleton without calling the factory again", () => {
    ensureMarketStreamClient();

    expect(ensureMarketStreamClient()).toBe(client);
    expect(factoryCalls).toBe(1);
  });

  test("a failed init leaves the guard open so the next call retries", () => {
    failure = new Error("socket unavailable");

    expect(() => ensureMarketStreamClient()).toThrow("socket unavailable");
    expect(useMarketDataStore.getState().marketStreamClient).toBeNull();

    expect(ensureMarketStreamClient()).toBe(client);
    expect(factoryCalls).toBe(2);
  });

  test("a re-entrant call returns null instead of opening a second socket", () => {
    let nested: (() => MarketStreamPort | null) | null = null;
    const reentrantFactory: MarketStreamFactory = () => {
      factoryCalls += 1;
      expect(nested?.()).toBeNull();
      return client;
    };
    const ensureReentrant = createMarketStreamBoot(store, reentrantFactory);
    nested = ensureReentrant;

    expect(ensureReentrant()).toBe(client);
    expect(factoryCalls).toBe(1);
  });
});
