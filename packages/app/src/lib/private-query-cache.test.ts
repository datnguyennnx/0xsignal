/// <reference types="bun-types" />
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import { clearPrivateQueries, clearUserQueries } from "./private-query-cache";
import { queryClient } from "@/lib/query-client";
import { queryKeys } from "@/lib/query-keys";

const SEED = { seeded: true };
const ADDRESS = "0xabc";

function seedCaches(): void {
  queryClient.setQueryData(queryKeys.user.clearinghouseState(ADDRESS), SEED);
  queryClient.setQueryData(queryKeys.alerts.list(), SEED);
  queryClient.setQueryData(queryKeys.whales.coin("BTC"), SEED);
  queryClient.setQueryData(queryKeys.market.meta(), SEED);
}

function isSeeded(key: readonly unknown[]): boolean {
  return queryClient.getQueryData(key) !== undefined;
}

beforeEach(() => {
  queryClient.clear();
  seedCaches();
});

afterEach(() => {
  queryClient.clear();
});

describe("private query cache eviction", () => {
  test("clearUserQueries drops the user's own rows and alerts but keeps public data", () => {
    clearUserQueries();

    expect(isSeeded(queryKeys.user.clearinghouseState(ADDRESS))).toBe(false);
    expect(isSeeded(queryKeys.alerts.list())).toBe(false);
    expect(isSeeded(queryKeys.whales.coin("BTC"))).toBe(true);
    expect(isSeeded(queryKeys.market.meta())).toBe(true);
  });

  test("clearPrivateQueries also drops whale views while market data survives", () => {
    clearPrivateQueries();

    expect(isSeeded(queryKeys.user.clearinghouseState(ADDRESS))).toBe(false);
    expect(isSeeded(queryKeys.alerts.list())).toBe(false);
    expect(isSeeded(queryKeys.whales.coin("BTC"))).toBe(false);
    expect(isSeeded(queryKeys.market.meta())).toBe(true);
  });
});
