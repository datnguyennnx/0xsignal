/// <reference types="bun-types" />
import { afterEach, beforeEach, describe, expect, jest, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";

import { registerAuthTokenBridge } from "@/lib/auth-token";
import { queryKeys } from "@/lib/query-keys";
import { useAuthStore } from "@/stores/use-auth-store";
import { restoreDomGlobals } from "../../../../test/setup";
import { cleanup, renderDom } from "../../../../test/render";
import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import { stubFetch } from "@/test/fixtures";
import * as effectiveAddressModule from "@/hooks/use-effective-address";
import * as userStreamModule from "../lib/user-stream-default";

import {
  clearUserDataWsWrites,
  markUserDataWsWrite,
  resolveUserDataRestResult,
  USER_WS_WRITE_TRACKER_LIMIT,
  userRestRefetchInterval,
} from "./user-query-race";
import { useClearinghouseState } from "./use-user-data";

const USER_REST_FALLBACK_MS = 30_000;

const ADDRESS = "0x0000000000000000000000000000000000000001";
const realDateNow = Date.now;
let nowMs = 0;

const installDocument = (visibilityState: DocumentVisibilityState): void => {
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { visibilityState },
  });
};

beforeEach(() => {
  nowMs = 1_000_000;
  Date.now = () => nowMs;
});

afterEach(() => {
  cleanup();
  Date.now = realDateNow;
  restoreDomGlobals();
  useAuthStore.setState({ token: null, isAuthenticated: false });
});

const restState = { time: 1_000 };
const wsState = { time: 1_001 };

describe("user data REST/WS race guard", () => {
  test("a WS frame landing during an in-flight REST read discards the REST response", async () => {
    const key = queryKeys.user.clearinghouseState(ADDRESS);
    let resolveResponse!: (value: typeof restState) => void;
    const response = new Promise<typeof restState>((resolve) => {
      resolveResponse = resolve;
    });

    const startedAt = Date.now();
    let cached: typeof restState | undefined = undefined;
    const request = (async () => {
      const data = await response;
      return resolveUserDataRestResult(key, startedAt, data, () => cached);
    })();

    // The newer WS frame lands while the request is still in flight.
    nowMs += 1;
    cached = wsState;
    markUserDataWsWrite(key);
    resolveResponse(restState);

    expect(await request).toBe(wsState);
  });

  test("a REST read with no newer WS frame is kept", async () => {
    const key = queryKeys.user.openOrders(ADDRESS);

    const startedAt = Date.now();
    const result = resolveUserDataRestResult(key, startedAt, restState, () => wsState);

    expect(result).toBe(restState);
  });

  test("a WS frame older than the request does not block the REST read", () => {
    const key = queryKeys.user.fills(ADDRESS);
    markUserDataWsWrite(key);
    nowMs += 1;
    const startedAt = Date.now();

    const result = resolveUserDataRestResult(key, startedAt, restState, () => wsState);

    expect(result).toBe(restState);
  });

  test("the cache wins only when it exists, otherwise the response is used", () => {
    const key = queryKeys.user.spotClearinghouseState(ADDRESS);
    const startedAt = Date.now();
    nowMs += 1;
    markUserDataWsWrite(key);

    expect(resolveUserDataRestResult(key, startedAt, restState, () => undefined)).toBe(restState);
  });

  test("bounds tracked keys and clears them when the session ends", () => {
    const evictedKey = queryKeys.user.clearinghouseState(ADDRESS);
    const startedAt = Date.now() - 1;
    markUserDataWsWrite(evictedKey);
    for (let index = 0; index <= USER_WS_WRITE_TRACKER_LIMIT; index += 1) {
      markUserDataWsWrite(["evicted", index]);
    }
    expect(resolveUserDataRestResult(evictedKey, startedAt, restState, () => wsState)).toBe(
      restState,
    );

    const newestKey = ["evicted", USER_WS_WRITE_TRACKER_LIMIT];
    expect(resolveUserDataRestResult(newestKey, startedAt, restState, () => wsState)).toBe(wsState);

    clearUserDataWsWrites();
    expect(resolveUserDataRestResult(newestKey, startedAt, restState, () => wsState)).toBe(
      restState,
    );
  });
});

const CLEARINGHOUSE_DATA = {
  marginSummary: {
    accountValue: "0",
    totalNtlPos: "0",
    totalRawUsd: "0",
    totalMarginUsed: "0",
  },
  crossMarginSummary: {
    accountValue: "0",
    totalNtlPos: "0",
    totalRawUsd: "0",
    totalMarginUsed: "0",
  },
  crossMaintenanceMarginUsed: "0",
  withdrawable: "0",
  assetPositions: [],
  time: 1,
};

function ClearinghouseProbe() {
  const query = useClearinghouseState();
  return createElement(
    "output",
    { "data-testid": "clearinghouse-query" },
    query.isLoading ? "loading" : query.data === undefined ? "idle" : "ready",
  );
}

const hookScopes = (): ModuleStubScope[] => [
  stubModule(effectiveAddressModule, () => ({
    useOwnAddress: () => ADDRESS,
    useWhaleAddress: () => undefined,
    useIsSigningDisabled: () => false,
  })),
  stubModule(userStreamModule, () => ({
    subscribeClearinghouseState: () => Promise.resolve({ unsubscribe: () => undefined }),
    subscribeSpotState: () => Promise.resolve({ unsubscribe: () => undefined }),
    subscribeOpenOrders: () => Promise.resolve({ unsubscribe: () => undefined }),
    subscribeUserFills: () => Promise.resolve({ unsubscribe: () => undefined }),
    getUserStreamConnectionState: () => "idle",
    onUserStreamConnectionStateChange: () => () => undefined,
    reportUserStreamFailure: () => undefined,
  })),
];

describe("user data REST-first query gate", () => {
  const realFetch = globalThis.fetch;

  beforeEach(() => {
    registerAuthTokenBridge({
      read: () => useAuthStore.getState().token,
      write: (token) => {
        useAuthStore.getState().setToken(token);
      },
    });
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  test("an enabled gate starts REST immediately without waiting for the old grace window", () => {
    jest.useFakeTimers();
    const scopes = hookScopes();
    try {
      useAuthStore.setState({ token: null, isAuthenticated: false });
      const calls = stubFetch(CLEARINGHOUSE_DATA);
      const disabledClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const disabledView = renderDom(
        createElement(
          QueryClientProvider,
          { client: disabledClient },
          createElement(ClearinghouseProbe),
        ),
      );

      expect(calls).toHaveLength(0);
      expect(disabledView.getByTestId("clearinghouse-query").textContent).toBe("idle");
      cleanup();

      useAuthStore.setState({ token: "test-token", isAuthenticated: true });
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const view = renderDom(
        createElement(QueryClientProvider, { client }, createElement(ClearinghouseProbe)),
      );

      expect(calls).toHaveLength(1);
      expect(view.getByTestId("clearinghouse-query").textContent).toBe("loading");
      cleanup();
    } finally {
      cleanup();
      for (const scope of scopes) scope.restore();
      jest.useRealTimers();
    }
  });
});

describe("user data REST fallback interval", () => {
  test("polls every 30s while the stream is not live and the tab is visible", () => {
    installDocument("visible");

    expect(userRestRefetchInterval(false)).toBe(USER_REST_FALLBACK_MS);
  });

  test("stops polling while the stream is live", () => {
    installDocument("visible");

    expect(userRestRefetchInterval(true)).toBe(false);
  });

  test("stops polling while the tab is hidden", () => {
    installDocument("hidden");

    expect(userRestRefetchInterval(false)).toBe(false);
    expect(userRestRefetchInterval(true)).toBe(false);
  });
});
