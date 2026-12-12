/// <reference types="bun-types" />
import { afterEach, describe, expect, spyOn, test } from "bun:test";

import { queryClient } from "@/lib/query-client";
import { refreshTokenPath } from "@/lib/route-registry";

import {
  authSessionPatch,
  initializeAuthSession,
  mergePersistedAuthState,
  selectPersistedAuthState,
  type AuthSessionEvent,
  type AuthSessionPatch,
  type AuthSessionState,
  type AuthUser,
} from "./auth-session";

const ada: AuthUser = {
  userId: "user-1",
  provider: "google",
  avatarUrl: null,
  displayName: "Ada",
};

const liveState: AuthSessionState & { hasLinkedWallet: boolean } = {
  token: "live-token",
  isAuthenticated: true,
  isLoading: false,
  user: ada,
  hasLinkedWallet: true,
};

const transitions: ReadonlyArray<{
  name: string;
  event: AuthSessionEvent;
  patch: AuthSessionPatch;
}> = [
  {
    name: "setting a token authenticates the session",
    event: { type: "token", token: "fresh-token" },
    patch: { token: "fresh-token", isAuthenticated: true },
  },
  {
    name: "clearing the token deauthenticates the session",
    event: { type: "token", token: null },
    patch: { token: null, isAuthenticated: false },
  },
  {
    name: "a loaded profile replaces the user",
    event: { type: "user", user: ada },
    patch: { user: ada },
  },
  {
    name: "a cleared session drops the token and user",
    event: { type: "cleared" },
    patch: { token: null, isAuthenticated: false, user: null },
  },
  {
    name: "loading toggles without touching the session",
    event: { type: "loading", loading: false },
    patch: { isLoading: false },
  },
];

describe("session transition table", () => {
  for (const { name, event, patch } of transitions) {
    test(name, () => {
      expect(authSessionPatch(event)).toEqual(patch);
    });
  }
});

describe("session persistence", () => {
  test("only the user and wallet flag are persisted", () => {
    const persisted = selectPersistedAuthState(liveState);

    expect(persisted).toEqual({ user: ada, hasLinkedWallet: true });
    expect(Object.keys(persisted).toSorted()).toEqual(["hasLinkedWallet", "user"]);
    expect(JSON.stringify(persisted)).not.toContain("live-token");
  });

  test("rehydrate drops a stale token and restores a valid profile", () => {
    const merged = mergePersistedAuthState(
      {
        token: "stale-token",
        isAuthenticated: true,
        user: ada,
        hasLinkedWallet: true,
      },
      liveState,
    );

    expect(merged.token).toBeNull();
    expect(merged.isAuthenticated).toBe(false);
    expect(merged.user).toEqual(ada);
    expect(merged.hasLinkedWallet).toBe(true);
  });

  test("rehydrate rejects a malformed user and resets the wallet flag", () => {
    const target: AuthSessionState & { hasLinkedWallet: boolean } = {
      ...liveState,
      hasLinkedWallet: true,
    };
    const merged = mergePersistedAuthState({ user: { userId: 1 }, hasLinkedWallet: "yes" }, target);

    expect(merged.user).toBeNull();
    expect(merged.hasLinkedWallet).toBe(false);
  });
});

describe("session bootstrap", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test("a refresh 401 boots anonymous and keeps the public caches", async () => {
    const removeQueries = spyOn(queryClient, "removeQueries");
    const events: AuthSessionEvent[] = [];
    const requested: string[] = [];
    let settle = (): void => {};
    const settled = new Promise<void>((resolve) => {
      settle = resolve;
    });

    globalThis.fetch = Object.assign(
      (input: RequestInfo | URL) => {
        requested.push(input instanceof Request ? input.url : String(input));
        return Promise.resolve(
          new Response(JSON.stringify({ error: "Session expired" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          }),
        );
      },
      { preconnect: (_url: string | URL) => {} },
    );

    const cancel = initializeAuthSession({
      emit: (event) => {
        events.push(event);
        if (event.type === "loading" && !event.loading) settle();
      },
      refreshWallets: () => Promise.resolve(),
    });

    await settled;
    cancel();

    try {
      expect(requested).toHaveLength(1);
      expect(requested[0]?.includes(refreshTokenPath())).toBe(true);
      expect(events).toEqual([{ type: "cleared" }, { type: "loading", loading: false }]);
      expect(authSessionPatch(events[0]!)).toEqual({
        token: null,
        isAuthenticated: false,
        user: null,
      });

      const clearedRoots = removeQueries.mock.calls.map(
        (call) => (call[0] as { queryKey?: readonly string[] } | undefined)?.queryKey,
      );
      expect(clearedRoots).toContainEqual(["user"]);
      expect(clearedRoots).not.toContainEqual(["whales"]);
      expect(clearedRoots).not.toContainEqual(["market"]);
    } finally {
      removeQueries.mockRestore();
    }
  });
});
