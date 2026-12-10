/// <reference types="bun-types" />
import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { toast } from "sonner";

const authSpecifier = "./use-auth-store?isolated";
const { mergePersistedAuthState, selectPersistedAuthState, useAuthStore } = (await import(
  authSpecifier
)) as typeof import("./use-auth-store");
import { queryClient } from "@/lib/query-client";
import { BOOTSTRAP_SKIP_PATHS, refreshTokenPath } from "@/lib/route-registry";

const originalFetch = globalThis.fetch;

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : String(input);
}

function successFetch(
  refreshCalls: string[],
  captureAuthHeader: (header: string | null) => void,
): typeof fetch {
  const fetcher = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = urlOf(input);
    if (url.endsWith(refreshTokenPath())) {
      refreshCalls.push(url);
      return Promise.resolve(
        Response.json({ accessToken: "fresh-token", tokenType: "Bearer", expiresIn: 900 }),
      );
    }
    if (url.endsWith("/auth/me")) {
      captureAuthHeader(new Headers(init?.headers).get("Authorization"));
      return Promise.resolve(
        Response.json({
          userId: "user-1",
          provider: "google",
          avatarUrl: null,
          displayName: "Ada",
        }),
      );
    }
    if (url.endsWith("/wallets")) {
      return Promise.resolve(Response.json([]));
    }
    return Promise.reject(new Error(`unexpected request: ${url}`));
  };
  return Object.assign(fetcher, { preconnect: (_url: string | URL) => {} });
}

function failingRefreshFetch(input: string | URL | Request): Promise<Response> {
  const url = urlOf(input);
  if (url.endsWith(refreshTokenPath())) {
    return Promise.resolve(
      new Response(JSON.stringify({ error: "Session expired" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }),
    );
  }
  return Promise.reject(new Error(`unexpected request: ${url}`));
}

function resetStore(): void {
  useAuthStore.setState({
    token: null,
    isAuthenticated: false,
    isLoading: true,
    user: null,
    hasLinkedWallet: false,
  });
}

/** `initialize()` reads only the pathname; a minimal window keeps the route under test. */
function stubPathname(pathname: string): () => void {
  const previousWindow = globalThis.window;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: { location: { pathname } },
  });
  return () => {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      writable: true,
      value: previousWindow,
    });
  };
}

function waitForLoaded(): Promise<void> {
  return new Promise((resolve) => {
    if (!useAuthStore.getState().isLoading) {
      resolve();
      return;
    }
    const unsubscribe = useAuthStore.subscribe(
      (state) => state.isLoading,
      (loading) => {
        if (loading) return;
        unsubscribe();
        resolve();
      },
    );
  });
}

describe("auth store token handling", () => {
  beforeEach(resetStore);

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetStore();
  });

  test("persisted state never serializes the access token", () => {
    useAuthStore.getState().setToken("super-secret-token");

    const persisted = selectPersistedAuthState(useAuthStore.getState());
    const serialized = JSON.stringify(persisted);

    expect(serialized).not.toContain("super-secret-token");
    expect(serialized).not.toContain("token");
    expect(Object.keys(persisted).toSorted()).toEqual(["hasLinkedWallet", "user"]);
  });

  test("a stale persisted token is dropped on rehydrate", () => {
    const merged = mergePersistedAuthState(
      {
        token: "stale-token",
        isAuthenticated: true,
        user: {
          userId: "user-1",
          provider: "google",
          avatarUrl: null,
          displayName: "Ada",
        },
        hasLinkedWallet: true,
      },
      useAuthStore.getState(),
    );

    expect(merged.token).toBeNull();
    expect(merged.isAuthenticated).toBe(false);
    expect(merged.user?.userId).toBe("user-1");
    expect(merged.hasLinkedWallet).toBe(true);
  });

  test("a fresh mount refreshes exactly once and attaches the token", async () => {
    const refreshCalls: string[] = [];
    const seen: { authHeader: string | null } = { authHeader: null };
    globalThis.fetch = successFetch(refreshCalls, (value) => {
      seen.authHeader = value;
    });

    const cancel = useAuthStore.getState().initialize();
    await waitForLoaded();
    cancel();

    expect(refreshCalls).toHaveLength(1);
    expect(seen.authHeader).toBe("Bearer fresh-token");
    expect(useAuthStore.getState().token).toBe("fresh-token");
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().user?.userId).toBe("user-1");
  });

  test("a direct /alerts load refreshes the session on boot", async () => {
    const refreshCalls: string[] = [];
    const restoreWindow = stubPathname("/alerts");
    globalThis.fetch = successFetch(refreshCalls, () => {});

    try {
      const cancel = useAuthStore.getState().initialize();
      await waitForLoaded();
      cancel();

      expect(refreshCalls).toHaveLength(1);
      expect(useAuthStore.getState().isAuthenticated).toBe(true);
      expect(useAuthStore.getState().token).toBe("fresh-token");
    } finally {
      restoreWindow();
    }
  });

  test("the sign-in handshake routes skip the boot refresh", async () => {
    for (const pathname of BOOTSTRAP_SKIP_PATHS) {
      const refreshCalls: string[] = [];
      const restoreWindow = stubPathname(pathname);
      resetStore();
      globalThis.fetch = successFetch(refreshCalls, () => {});

      try {
        const cancel = useAuthStore.getState().initialize();
        await waitForLoaded();
        cancel();

        expect(refreshCalls).toHaveLength(0);
        expect(useAuthStore.getState().isAuthenticated).toBe(false);
      } finally {
        restoreWindow();
      }
    }
  });

  test("a failed refresh keeps public whale and market caches", async () => {
    const toastError = spyOn(toast, "error");
    const removeQueries = spyOn(queryClient, "removeQueries");
    globalThis.fetch = Object.assign(failingRefreshFetch, {
      preconnect: (_url: string | URL) => {},
    });

    const cancel = useAuthStore.getState().initialize();
    await waitForLoaded();
    cancel();

    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(toastError).not.toHaveBeenCalled();

    const clearedRoots = removeQueries.mock.calls.map(
      (call) => (call[0] as { queryKey?: readonly string[] } | undefined)?.queryKey,
    );
    expect(clearedRoots).toContainEqual(["user"]);
    expect(clearedRoots).toContainEqual(["alerts"]);
    expect(clearedRoots).not.toContainEqual(["whales"]);
    expect(clearedRoots).not.toContainEqual(["market"]);

    removeQueries.mockRestore();
    toastError.mockRestore();
  });

  test("signOut drops the user, alerts, and whales query caches", async () => {
    const removeQueries = spyOn(queryClient, "removeQueries");
    globalThis.fetch = Object.assign(() => Promise.resolve(Response.json({})), {
      preconnect: (_url: string | URL) => {},
    });

    await useAuthStore.getState().signOut();

    const clearedRoots = removeQueries.mock.calls.map(
      (call) => (call[0] as { queryKey?: readonly string[] } | undefined)?.queryKey,
    );
    expect(clearedRoots).toContainEqual(["user"]);
    expect(clearedRoots).toContainEqual(["alerts"]);
    expect(clearedRoots).toContainEqual(["whales"]);
    expect(clearedRoots).not.toContainEqual(["market"]);
    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();

    removeQueries.mockRestore();
  });

  test("a failed signOut is surfaced to the UI and still clears the local session", async () => {
    const toastError = spyOn(toast, "error");
    const consoleError = spyOn(console, "error").mockImplementation(() => {});
    globalThis.fetch = Object.assign(
      () =>
        Promise.resolve(
          new Response(JSON.stringify({ error: "logout unavailable" }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          }),
        ),
      { preconnect: (_url: string | URL) => {} },
    );
    useAuthStore.setState({
      token: "live-token",
      isAuthenticated: true,
      user: { userId: "user-1", provider: "google", avatarUrl: null, displayName: "Ada" },
      hasLinkedWallet: true,
    });

    await useAuthStore.getState().signOut();

    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledWith(
      "Sign out failed",
      expect.objectContaining({ description: expect.stringContaining("local session") }),
    );
    expect(consoleError).not.toHaveBeenCalled();
    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();

    toastError.mockRestore();
    consoleError.mockRestore();
  });
});
