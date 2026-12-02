/// <reference types="bun-types" />
import { afterAll, beforeEach, describe, expect, test } from "bun:test";

import { apiFetch, isAuthScopedUrl } from "./api-base";
import { registerAuthTokenBridge } from "./auth-token";

const realFetch = globalThis.fetch;
let token: string | null = null;

registerAuthTokenBridge({
  read: () => token,
  write: (next) => {
    token = next;
  },
});

interface Captured {
  authorization: string | null;
  calls: number;
}

function stubFetch(): Captured {
  const captured: Captured = { authorization: null, calls: 0 };
  globalThis.fetch = Object.assign(
    (_input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      captured.calls += 1;
      captured.authorization = new Headers(init?.headers).get("Authorization");
      return Promise.resolve(Response.json({ ok: true }));
    },
    { preconnect: (_url: string | URL) => {} },
  );
  return captured;
}

beforeEach(() => {
  token = null;
});

afterAll(() => {
  globalThis.fetch = realFetch;
  registerAuthTokenBridge({ read: () => null, write: () => {} });
});

describe("isAuthScopedUrl", () => {
  test("covers every bearer-carrying endpoint", () => {
    for (const url of [
      "/api/alerts",
      "/api/alerts/list",
      "/api/user/0xabc/positions",
      "/api/exchange",
      "/wallets",
      "https://api.example.com/api/alerts/42",
    ]) {
      expect(isAuthScopedUrl(url)).toBe(true);
    }
  });

  test("leaves public data and the refresh call outside the session", () => {
    for (const url of [
      "/api/markets",
      "/api/market/BTC",
      "/api/whales/positions",
      "/api/calendar",
      "/api/auth/refresh",
      "/auth/refresh",
      "https://api.example.com/api/auth/refresh",
    ]) {
      expect(isAuthScopedUrl(url)).toBe(false);
    }
  });
});

describe("apiFetch auth attachment", () => {
  test("attaches the bearer to an alerts request when signed in", async () => {
    token = "session-token";
    const captured = stubFetch();

    await apiFetch("/api/alerts");

    expect(captured.calls).toBe(1);
    expect(captured.authorization).toBe("Bearer session-token");
  });

  test("never attaches the bearer to public market data", async () => {
    token = "session-token";
    const captured = stubFetch();

    await apiFetch("/api/markets");

    expect(captured.calls).toBe(1);
    expect(captured.authorization).toBeNull();
  });
});
