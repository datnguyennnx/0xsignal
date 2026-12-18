/// <reference types="bun-types" />
import "../../test/setup";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { PortfolioResponse } from "@0xsignal/shared";

import { ApiError } from "@/lib/api-error";
import { registerAuthTokenBridge } from "@/lib/auth-token";
import { stubFetch } from "../test/fixtures";
import { useAuthStore } from "@/stores/use-auth-store";

import { backendReads, readWithFallback } from "./hl-fallback";

const USER = `0x${"a".repeat(40)}`;
const realFetch = globalThis.fetch;

const directResult: PortfolioResponse = [
  ["day", { accountValueHistory: [], pnlHistory: [], vlm: "direct" }],
];
const backendResult: PortfolioResponse = [
  ["day", { accountValueHistory: [], pnlHistory: [], vlm: "backend" }],
];

const networkFailure = (): Error | null => null;

beforeEach(() => {
  // Other test files re-register the process-wide bridge; point it back at the store.
  registerAuthTokenBridge({
    read: () => useAuthStore.getState().token,
    write: (token) => {
      useAuthStore.getState().setToken(token);
    },
  });
  useAuthStore.setState({ token: null, isAuthenticated: false });
});

afterEach(() => {
  globalThis.fetch = realFetch;
  useAuthStore.setState({ token: null, isAuthenticated: false });
});

describe("readWithFallback auth gating", () => {
  test("returns the direct result without touching the auth backend when anonymous", async () => {
    const calls = stubFetch({ data: backendResult });

    const result = await readWithFallback(
      () => Promise.resolve(directResult),
      () => backendReads.portfolio(USER),
      networkFailure,
    );

    expect(result).toBe(directResult);
    expect(calls).toHaveLength(0);
  });

  test("does not fall back to the auth backend on an anonymous network failure", async () => {
    const calls = stubFetch({ data: backendResult });

    const failure = await readWithFallback(
      () => Promise.reject(new TypeError("network down")),
      () => backendReads.portfolio(USER),
      networkFailure,
    ).catch((cause: unknown) => cause);

    expect(failure).toBeInstanceOf(ApiError);
    expect(calls).toHaveLength(0);
  });

  test("uses the auth backend for a signed-in network failure", async () => {
    useAuthStore.setState({ token: "test-token", isAuthenticated: true });
    const calls = stubFetch({ data: backendResult });

    const result = await readWithFallback(
      () => Promise.reject(new TypeError("network down")),
      () => backendReads.portfolio(USER),
      networkFailure,
    );

    expect(result).toEqual(backendResult);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toContain("/api/user/portfolio");
    expect(calls[0]?.authorization).toBe("Bearer test-token");
  });

  test("surfaces a classified failure without calling the auth backend", async () => {
    useAuthStore.setState({ token: "test-token", isAuthenticated: true });
    const calls = stubFetch({ data: backendResult });
    const failure = new ApiError("local failure");

    const result = await readWithFallback(
      () => Promise.reject(new TypeError("local failure")),
      () => backendReads.portfolio(USER),
      () => failure,
    ).catch((cause: unknown) => cause);

    expect(result).toBe(failure);
    expect(calls).toHaveLength(0);
  });
});
