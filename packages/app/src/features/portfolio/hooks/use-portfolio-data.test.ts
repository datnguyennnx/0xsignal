/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";

import { stubModule } from "../../../../test/isolate";
import { cleanup } from "../../../../test/render";
import { HL_INFO_URL, stubFetch } from "../../../test/fixtures";
import * as effectiveAddressModule from "@/hooks/use-effective-address";
import { useAuthStore } from "@/stores/use-auth-store";

import { usePortfolio, useWhaleClearinghouseState } from "./use-portfolio-data";

const WHALE = "0x0000000000000000000000000000000000000002";
const OWN = "0x0000000000000000000000000000000000000001";
const realFetch = globalThis.fetch;

let ownAddress: string | undefined;

const effectiveAddress = stubModule(effectiveAddressModule, () => ({
  useOwnAddress: () => ownAddress,
  useWhaleAddress: () => undefined,
  useIsSigningDisabled: () => false,
}));

const emptyState = {
  marginSummary: { accountValue: "0", totalNtlPos: "0", totalRawUsd: "0", totalMarginUsed: "0" },
  crossMarginSummary: {
    accountValue: "0",
    totalNtlPos: "0",
    totalRawUsd: "0",
    totalMarginUsed: "0",
  },
  crossMaintenanceMarginUsed: "0",
  withdrawable: "0",
  assetPositions: [],
  time: 1_700_000_000_000,
};

function renderWithClient<T>(hook: () => T) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const rendered = renderHook(hook, {
    wrapper: ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children),
  });
  return { ...rendered, client };
}

afterEach(() => {
  cleanup();
  ownAddress = undefined;
  globalThis.fetch = realFetch;
  useAuthStore.setState({ token: null, isAuthenticated: false });
});

afterAll(() => {
  effectiveAddress.restore();
});

describe("whale clearinghouse query", () => {
  test("is disabled without an address", () => {
    const calls = stubFetch(emptyState);
    const missing = renderWithClient(() => useWhaleClearinghouseState());
    expect(calls).toHaveLength(0);
    missing.unmount();

    const empty = renderWithClient(() => useWhaleClearinghouseState(""));
    expect(calls).toHaveLength(0);
    empty.unmount();
  });

  test("needs no auth session and reads the whale directly", async () => {
    const calls = stubFetch(emptyState);
    const { result } = renderWithClient(() => useWhaleClearinghouseState(WHALE));

    await waitFor(() => {
      expect(result.current.data).toEqual(emptyState);
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url.startsWith(HL_INFO_URL)).toBe(true);
    expect(calls[0]?.authorization).toBeNull();
    expect(calls.some((call) => call.url.includes("/api/user/"))).toBe(false);
  });

  test("observing a whale address leaves no stream-status query entries", async () => {
    stubFetch(emptyState);
    const { result, client } = renderWithClient(() => useWhaleClearinghouseState(WHALE));

    await waitFor(() => {
      expect(result.current.data).toEqual(emptyState);
    });

    expect(client.getQueryCache().findAll({ queryKey: ["whale-stream-status"] })).toHaveLength(0);
  });
});

describe("own account query gate", () => {
  test("does not fetch before sign-in", () => {
    ownAddress = OWN;
    const calls = stubFetch([]);

    renderWithClient(() => usePortfolio());

    expect(calls).toHaveLength(0);
  });

  test("fetches once signed in with a wallet address", async () => {
    ownAddress = OWN;
    useAuthStore.setState({ token: "test-token", isAuthenticated: true });
    const calls = stubFetch([]);

    renderWithClient(() => usePortfolio());

    await waitFor(() => {
      expect(calls).toHaveLength(1);
    });
  });

  test("still requires a wallet address and caller permission", () => {
    useAuthStore.setState({ token: "test-token", isAuthenticated: true });
    const calls = stubFetch([]);

    const noWallet = renderWithClient(() => usePortfolio());
    expect(calls).toHaveLength(0);
    noWallet.unmount();

    ownAddress = OWN;
    const disabled = renderWithClient(() => usePortfolio(false));
    expect(calls).toHaveLength(0);
    disabled.unmount();
  });
});
