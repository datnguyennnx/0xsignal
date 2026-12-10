import type { AuthMeResponse } from "@0xsignal/shared";
import { toast } from "sonner";
import { isRecord } from "@/core/utils/identity";
import { ApiError } from "@/lib/api-error";
import { evictOnSessionLoss, evictOnSignOut } from "@/lib/private-query-cache";
import { isBootstrapSkipPath } from "@/lib/route-registry";
import { getAuthMe, logout, refreshToken } from "@/services/api/auth";

export type AuthUser = AuthMeResponse;

export interface AuthSessionState {
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  user: AuthUser | null;
}

export type AuthSessionPatch = Partial<AuthSessionState>;

export type AuthSessionEvent =
  | { type: "token"; token: string | null }
  | { type: "user"; user: AuthUser | null }
  | { type: "cleared" }
  | { type: "loading"; loading: boolean };

export function authSessionPatch(event: AuthSessionEvent): AuthSessionPatch {
  if (event.type === "token") {
    return { token: event.token, isAuthenticated: event.token !== null };
  }
  if (event.type === "user") {
    return { user: event.user };
  }
  if (event.type === "cleared") {
    return { token: null, isAuthenticated: false, user: null };
  }
  return { isLoading: event.loading };
}

export interface PersistedAuthState {
  user: AuthUser | null;
  hasLinkedWallet: boolean;
}

export function selectPersistedAuthState(state: {
  user: AuthUser | null;
  hasLinkedWallet: boolean;
}): PersistedAuthState {
  return {
    user: state.user,
    hasLinkedWallet: state.hasLinkedWallet,
  };
}

function isAuthMeResponse(value: unknown): value is AuthUser {
  return (
    isRecord(value) &&
    typeof value["userId"] === "string" &&
    typeof value["provider"] === "string" &&
    (value["avatarUrl"] === null || typeof value["avatarUrl"] === "string") &&
    (value["displayName"] === null || typeof value["displayName"] === "string")
  );
}

export function mergePersistedAuthState<T extends AuthSessionState & { hasLinkedWallet: boolean }>(
  persisted: unknown,
  current: T,
): T {
  const record = isRecord(persisted) ? persisted : {};
  return {
    ...current,
    token: null,
    isAuthenticated: false,
    user: isAuthMeResponse(record["user"]) ? record["user"] : null,
    hasLinkedWallet: record["hasLinkedWallet"] === true,
  };
}

export interface AuthSessionPort {
  emit: (event: AuthSessionEvent) => void;
  refreshWallets: () => Promise<void>;
}

export function initializeAuthSession(port: AuthSessionPort): () => void {
  let cancelled = false;

  void (async () => {
    if (typeof window !== "undefined" && isBootstrapSkipPath(window.location.pathname)) {
      if (!cancelled) port.emit({ type: "loading", loading: false });
      return;
    }

    try {
      const data = await refreshToken();

      const token = data?.accessToken;
      if (token !== undefined && token !== "") {
        if (!cancelled) port.emit({ type: "token", token });
        const [profileData] = await Promise.all([getAuthMe(), port.refreshWallets()]);

        if (profileData !== null) {
          if (cancelled) return;
          port.emit({ type: "user", user: profileData });
        }
      } else if (!cancelled) {
        evictOnSessionLoss();
        port.emit({ type: "cleared" });
      }
    } catch (error) {
      if (cancelled) return;
      if (error instanceof ApiError && error.status === 403) {
        toast.error("Account unavailable", {
          description: "Your account may be suspended or inactive. Please contact support.",
        });
      }

      evictOnSessionLoss();
      port.emit({ type: "cleared" });
    } finally {
      if (!cancelled) port.emit({ type: "loading", loading: false });
    }
  })();

  return () => {
    cancelled = true;
  };
}

export async function endAuthSession(): Promise<void> {
  try {
    await logout();
  } catch {
    toast.error("Sign out failed", {
      description: "Your local session was cleared; try again to end the server session.",
    });
  }
  evictOnSignOut();
}
