/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import {
  authSessionPatch,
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
