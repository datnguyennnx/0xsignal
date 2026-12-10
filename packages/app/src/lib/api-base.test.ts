/// <reference types="bun-types" />
import { afterAll, beforeEach, describe, expect, test } from "bun:test";

import { apiFetch, isAuthScopedUrl } from "./api-base";
import { registerAuthTokenBridge } from "./auth-token";
import { AUTHED_PREFIXES, REFRESH_TOKEN_PATH, isAuthedApiPath } from "./route-registry";
import { ALERTS_API_ROOT } from "@/services/api/alerts";
import { AUTH_ME_API_ROOT } from "@/services/api/auth";
import { WALLETS_API_ROOT } from "@/services/api/credentials";
import { EXCHANGE_API_ROOT } from "@/services/api/exchange";
import { USER_API_ROOT } from "@/services/api/user";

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
      `/api${REFRESH_TOKEN_PATH}`,
      REFRESH_TOKEN_PATH,
      `https://api.example.com/api${REFRESH_TOKEN_PATH}`,
    ]) {
      expect(isAuthScopedUrl(url)).toBe(false);
    }
  });
});

describe("authed API roots", () => {
  test("every service root registers itself with the auth gate", () => {
    const roots = [
      ALERTS_API_ROOT,
      AUTH_ME_API_ROOT,
      WALLETS_API_ROOT,
      EXCHANGE_API_ROOT,
      USER_API_ROOT,
    ];

    expect(new Set(AUTHED_PREFIXES)).toEqual(new Set(roots));
    for (const root of roots) {
      expect(isAuthedApiPath(root)).toBe(true);
      expect(isAuthedApiPath(`/api${root}`)).toBe(true);
      expect(isAuthedApiPath(`/api${root}/next-endpoint`)).toBe(true);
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
