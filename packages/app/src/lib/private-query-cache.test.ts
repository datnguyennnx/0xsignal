/// <reference types="bun-types" />
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import { clearPrivateQueries, clearUserQueries } from "./private-query-cache";
import { queryClient } from "@/lib/query-client";
import {
  privateQueryRoots,
  queryKeys,
  queryNamespacePolicy,
  sessionQueryRoots,
  type QueryNamespacePolicy,
} from "@/lib/query-keys";

const SEED = { seeded: true };
const ADDRESS = "0xabc";
const PROBE = "probe";

function seedCaches(): void {
  queryClient.setQueryData(queryKeys.user.clearinghouseState(ADDRESS), SEED);
  queryClient.setQueryData(queryKeys.alerts.list(), SEED);
  queryClient.setQueryData(queryKeys.whales.coin("BTC"), SEED);
  queryClient.setQueryData(queryKeys.market.meta(), SEED);
}

function isSeeded(key: readonly unknown[]): boolean {
  return queryClient.getQueryData(key) !== undefined;
}

function policyEntries(): [string, QueryNamespacePolicy][] {
  return Object.entries(queryNamespacePolicy);
}

function namesWhere(keep: (policy: QueryNamespacePolicy) => boolean): string[] {
  return policyEntries()
    .filter(([, policy]) => keep(policy))
    .map(([name]) => name);
}

function rootNames(roots: readonly (readonly string[])[]): string[] {
  return roots.map((root) => root[0]);
}

function seedEveryNamespace(): void {
  for (const [, policy] of policyEntries()) {
    queryClient.setQueryData([...policy.root, PROBE], SEED);
  }
}

function survivingNamespaces(): string[] {
  return policyEntries()
    .filter(([, policy]) => isSeeded([...policy.root, PROBE]))
    .map(([name]) => name);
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

describe("namespace policy derivation", () => {
  test("sign-out roots are exactly the namespaces not flagged public", () => {
    expect(rootNames(privateQueryRoots)).toEqual(
      namesWhere((policy) => policy.privacy !== "public"),
    );
  });

  test("session-loss roots are exactly the account namespaces", () => {
    expect(rootNames(sessionQueryRoots)).toEqual(
      namesWhere((policy) => policy.privacy === "account"),
    );
  });

  test("every queryKeys namespace is claimed by exactly one policy", () => {
    const claimed = rootNames(policyEntries().map(([, policy]) => policy.root)).sort();
    const declared = Object.values(queryKeys)
      .map((namespace) => namespace.all[0])
      .sort();

    expect(claimed).toEqual(declared);
  });

  test("sign-out clears a nested key in every private namespace", () => {
    seedEveryNamespace();
    clearPrivateQueries();

    expect(survivingNamespaces()).toEqual(namesWhere((policy) => policy.privacy === "public"));
  });

  test("session loss keeps viewer namespaces warm", () => {
    seedEveryNamespace();
    clearUserQueries();

    expect(survivingNamespaces()).toEqual(namesWhere((policy) => policy.privacy !== "account"));
  });
});
