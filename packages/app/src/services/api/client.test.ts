/// <reference types="bun-types" />
import { afterEach, describe, expect, test } from "bun:test";
import { API_ERROR_CODES } from "@0xsignal/shared";

import { ApiError } from "../../lib/api-error";
import { readAuthToken, registerAuthTokenBridge } from "../../lib/auth-token";
import { refreshTokenPath } from "../../lib/route-registry";
import { fetchJson, shouldAttemptSilentRefresh } from "./client";
import "./exchange";

const TOKEN = "access-token";

describe("shouldAttemptSilentRefresh", () => {
  test("never refreshes from the refresh endpoint itself", () => {
    for (const url of [
      `/api${refreshTokenPath()}`,
      refreshTokenPath(),
      `https://api.example.com/api${refreshTokenPath()}`,
      `/api${refreshTokenPath()}?redirect=/trade`,
    ]) {
      expect(
        shouldAttemptSilentRefresh({ url, status: 401, isRetry: false, authToken: TOKEN }),
      ).toBe(false);
    }
  });

  test("does not refresh when there is no session hint", () => {
    expect(
      shouldAttemptSilentRefresh({
        url: "/api/exchange",
        status: 401,
        isRetry: false,
        authToken: null,
      }),
    ).toBe(false);
    expect(
      shouldAttemptSilentRefresh({
        url: "/api/exchange",
        status: 401,
        isRetry: false,
        authToken: "",
      }),
    ).toBe(false);
  });

  test("silently refreshes an authenticated non-refresh 401 exactly once", () => {
    const decision = {
      url: "/api/exchange",
      status: 401,
      isRetry: false,
      authToken: TOKEN,
    };
    expect(shouldAttemptSilentRefresh(decision)).toBe(true);
    expect(shouldAttemptSilentRefresh({ ...decision, isRetry: true })).toBe(false);
  });

  test("ignores non-401 responses", () => {
    expect(
      shouldAttemptSilentRefresh({
        url: "/api/exchange",
        status: 403,
        isRetry: false,
        authToken: TOKEN,
      }),
    ).toBe(false);
  });
});

const realFetch = globalThis.fetch;
let token: string | null = null;

registerAuthTokenBridge({
  read: () => token,
  write: (next) => {
    token = next;
  },
});

afterEach(() => {
  globalThis.fetch = realFetch;
  token = null;
});

const respondWith = (body: unknown, status: number, statusText: string): typeof fetch =>
  Object.assign(() => Promise.resolve(new Response(JSON.stringify(body), { status, statusText })), {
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

describe("fetchJson error mapping", () => {
  test("keeps a recognised wire code verbatim", async () => {
    globalThis.fetch = respondWith(
      { error: "market not found", code: API_ERROR_CODES.notFound },
      404,
      "Not Found",
    );

    const error = await capture(fetchJson("/api/market/NOPE"));

    expect(error).toBeInstanceOf(ApiError);
    expect(error instanceof ApiError ? error.code : null).toBe(API_ERROR_CODES.notFound);
  });

  test("drops an unknown code so callers fall back to status and message", async () => {
    globalThis.fetch = respondWith(
      { error: "upstream exploded", code: "SOMETHING_NEW" },
      400,
      "Bad Request",
    );

    const error = await capture(fetchJson("/api/thing"));
    const apiError = error instanceof ApiError ? error : null;

    expect(apiError).not.toBeNull();
    expect(apiError?.code).toBeUndefined();
    expect(apiError?.message).toBe("upstream exploded");
    expect(apiError?.status).toBe(400);
  });

  test("falls back to the status text when the body carries no error message", async () => {
    globalThis.fetch = respondWith({ unexpected: true }, 502, "Bad Gateway");

    const error = await capture(fetchJson("/api/thing"));
    const apiError = error instanceof ApiError ? error : null;

    expect(apiError?.message).toBe("API request failed: Bad Gateway");
    expect(apiError?.code).toBeUndefined();
  });
});

interface CallLog {
  refresh: number;
  exchange: number;
  markets: number;
}

function routeFetch(log: CallLog, refreshStatus = 200): typeof fetch {
  const fetcher = (input: RequestInfo | URL): Promise<Response> => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.endsWith(refreshTokenPath())) {
      log.refresh += 1;
      return Promise.resolve(
        refreshStatus === 200
          ? Response.json({ accessToken: "fresh-token" })
          : Response.json({ error: "No refresh token" }, { status: refreshStatus }),
      );
    }
    if (url.endsWith("/api/exchange")) {
      log.exchange += 1;
      return Promise.resolve(
        log.exchange === 1
          ? Response.json({ error: "Unauthorized" }, { status: 401 })
          : Response.json({ data: { ok: true } }),
      );
    }
    if (url.endsWith("/api/markets")) {
      log.markets += 1;
      return Promise.resolve(Response.json({ error: "Unauthorized" }, { status: 401 }));
    }
    return Promise.reject(new Error(`unexpected request: ${url}`));
  };
  return Object.assign(fetcher, { preconnect: (_url: string | URL) => {} });
}

describe("fetchJson 401 auth scope", () => {
  test("a public 401 never refreshes and leaves the token in place", async () => {
    token = TOKEN;
    const log: CallLog = { refresh: 0, exchange: 0, markets: 0 };
    globalThis.fetch = routeFetch(log);

    const error = await capture(fetchJson("/api/markets"));

    expect(error).toBeInstanceOf(ApiError);
    expect(error instanceof ApiError ? error.status : null).toBe(401);
    expect(log.refresh).toBe(0);
    expect(log.markets).toBe(1);
    expect(readAuthToken()).toBe(TOKEN);
  });

  test("an auth 401 refreshes once and replays the request", async () => {
    token = "auth-token-replay";
    const log: CallLog = { refresh: 0, exchange: 0, markets: 0 };
    globalThis.fetch = routeFetch(log);

    const result = await fetchJson<{ ok: boolean }>("/api/exchange");

    expect(result).toEqual({ ok: true });
    expect(log.refresh).toBe(1);
    expect(log.exchange).toBe(2);
    expect(readAuthToken()).toBe("fresh-token");
  });

  test("a failed refresh clears the token after an auth 401", async () => {
    token = "auth-token-dead";
    const log: CallLog = { refresh: 0, exchange: 0, markets: 0 };
    globalThis.fetch = routeFetch(log, 401);

    const error = await capture(fetchJson("/api/exchange"));

    expect(error).toBeInstanceOf(ApiError);
    expect(error instanceof ApiError ? error.status : null).toBe(401);
    expect(log.refresh).toBe(1);
    expect(log.exchange).toBe(1);
    expect(readAuthToken()).toBeNull();
  });
});
