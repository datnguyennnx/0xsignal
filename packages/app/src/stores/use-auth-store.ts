import { create } from "zustand";
import { subscribeWithSelector, persist } from "zustand/middleware";
import { toast } from "sonner";
import { getAuthMe, logout, refreshToken } from "@/services/api/auth";
import { listWallets } from "@/services/api/credentials";
import type { AuthMeResponse } from "@0xsignal/shared";
import { ApiError } from "@/lib/api-error";
import { registerAuthTokenBridge } from "@/lib/auth-token";
import { clearPrivateQueries, clearUserQueries } from "@/lib/private-query-cache";

/**
 * The sign-in handshake owns its own session. Every other route, `/alerts` included,
 * must restore the memory-only token on boot or a hard reload stays signed out.
 */
const BOOTSTRAP_SKIP_PATHS: ReadonlySet<string> = new Set(["/login", "/auth/callback"]);

function skipsBootstrap(pathname: string): boolean {
  return BOOTSTRAP_SKIP_PATHS.has(pathname);
}

export interface PersistedAuthState {
  user: AuthMeResponse | null;
  hasLinkedWallet: boolean;
}

export function selectPersistedAuthState(state: AuthStoreState): PersistedAuthState {
  return {
    user: state.user,
    hasLinkedWallet: state.hasLinkedWallet,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isAuthMeResponse(value: unknown): value is AuthMeResponse {
  return (
    isRecord(value) &&
    typeof value["userId"] === "string" &&
    typeof value["provider"] === "string" &&
    (value["avatarUrl"] === null || typeof value["avatarUrl"] === "string") &&
    (value["displayName"] === null || typeof value["displayName"] === "string")
  );
}

/** Persisted rows may retain the old access token; it must never re-enter the live store. */
export function mergePersistedAuthState(
  persisted: unknown,
  current: AuthStoreState,
): AuthStoreState {
  const record = isRecord(persisted) ? persisted : {};
  return {
    ...current,
    token: null,
    isAuthenticated: false,
    user: isAuthMeResponse(record["user"]) ? record["user"] : null,
    hasLinkedWallet: record["hasLinkedWallet"] === true,
  };
}

export interface AuthStoreState {
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  user: AuthMeResponse | null;
  hasLinkedWallet: boolean;
  hasUnverifiedWallet: boolean;

  // Actions
  setToken: (token: string | null) => void;
  setUser: (user: AuthMeResponse | null) => void;
  setLoading: (loading: boolean) => void;
  setHasLinkedWallet: (linked: boolean) => void;
  signOut: () => Promise<void>;
  refreshWalletStatus: () => Promise<void>;
  initialize: () => () => void;
}

export const useAuthStore = create<AuthStoreState>()(
  subscribeWithSelector(
    persist(
      (set, get) => ({
        token: null,
        isAuthenticated: false,
        isLoading: true,
        user: null,
        hasLinkedWallet: false,
        hasUnverifiedWallet: false,

        setToken: (token: string | null) => {
          set({ token, isAuthenticated: token !== null });
        },

        setUser: (user: AuthMeResponse | null) => {
          set({ user });
        },

        setLoading: (loading: boolean) => {
          set({ isLoading: loading });
        },

        setHasLinkedWallet: (linked: boolean) => {
          set({ hasLinkedWallet: linked });
        },

        signOut: async () => {
          try {
            await logout();
          } catch {
            toast.error("Sign out failed", {
              description: "Your local session was cleared; try again to end the server session.",
            });
          }
          clearPrivateQueries();
          set({
            token: null,
            isAuthenticated: false,
            user: null,
            hasLinkedWallet: false,
            hasUnverifiedWallet: false,
            isLoading: false,
          });
        },

        refreshWalletStatus: async () => {
          try {
            const wallets = await listWallets();
            set({
              hasLinkedWallet: wallets.length > 0,
              hasUnverifiedWallet: wallets.some((wallet) => !wallet.verified),
            });
          } catch {
            // Wallet fetch is non-critical; don't block auth
            set({ hasLinkedWallet: false, hasUnverifiedWallet: false });
          }
        },

        initialize: () => {
          let cancelled = false;

          void (async () => {
            if (typeof window !== "undefined" && skipsBootstrap(window.location.pathname)) {
              if (!cancelled) set({ isLoading: false });
              return;
            }

            try {
              const data = await refreshToken();

              const token = data?.accessToken;
              if (token !== undefined && token !== "") {
                // The token only lives in memory, so it must be written before any
                // authenticated request (including /auth/me) is issued.
                if (!cancelled) set({ token, isAuthenticated: true });
                // The profile and the wallet list are independent; fetch both at once.
                const [profileData] = await Promise.all([getAuthMe(), get().refreshWalletStatus()]);

                if (profileData !== null) {
                  if (cancelled) return;
                  const user: AuthMeResponse = {
                    userId: profileData.userId,
                    provider: profileData.provider,
                    avatarUrl: profileData.avatarUrl,
                    displayName: profileData.displayName,
                  };
                  set({ user });
                }
              } else if (!cancelled) {
                clearUserQueries();
                set({
                  token: null,
                  isAuthenticated: false,
                  user: null,
                  hasLinkedWallet: false,
                  hasUnverifiedWallet: false,
                });
              }
            } catch (err) {
              if (cancelled) return;
              // Show a toast for 403 (account suspended/deleted)
              if (err instanceof ApiError && err.status === 403) {
                toast.error("Account unavailable", {
                  description: "Your account may be suspended or inactive. Please contact support.",
                });
              }

              clearUserQueries();
              set({
                token: null,
                isAuthenticated: false,
                user: null,
                hasLinkedWallet: false,
                hasUnverifiedWallet: false,
              });
            } finally {
              if (!cancelled) set({ isLoading: false });
            }
          })();

          return () => {
            cancelled = true;
          };
        },
      }),
      {
        name: "auth-store",
        partialize: (state) => selectPersistedAuthState(state),
        merge: (persisted, current) => mergePersistedAuthState(persisted, current),
        onRehydrateStorage: () => (state) => {
          // Rewrite the persisted row so a token written by an older build is scrubbed.
          state?.setToken(null);
        },
      },
    ),
  ),
);

registerAuthTokenBridge({
  read: () => useAuthStore.getState().token,
  write: (token) => {
    useAuthStore.getState().setToken(token);
  },
});
