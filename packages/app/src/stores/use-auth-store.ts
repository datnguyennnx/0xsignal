import { create } from "zustand";
import { persist, subscribeWithSelector } from "zustand/middleware";
import {
  authSessionPatch,
  endAuthSession,
  initializeAuthSession,
  mergePersistedAuthState as mergePersistedSession,
  selectPersistedAuthState as selectPersistedSession,
  type AuthSessionState,
  type AuthUser,
  type PersistedAuthState as PersistedAuthStateShape,
} from "@/lib/auth-session";
import { registerAuthTokenBridge } from "@/lib/auth-token";
import { loginPath } from "@/lib/route-registry";
import { CLEARED_WALLET_STATUS, fetchWalletStatus, type WalletStatus } from "@/lib/wallet-listing";

export { loginPath };
export type PersistedAuthState = PersistedAuthStateShape;

export function selectPersistedAuthState(state: {
  user: AuthUser | null;
  hasLinkedWallet: boolean;
}): PersistedAuthState {
  return selectPersistedSession(state);
}

export function mergePersistedAuthState<T extends AuthSessionState & { hasLinkedWallet: boolean }>(
  persisted: unknown,
  current: T,
): T {
  return mergePersistedSession(persisted, current);
}

export interface AuthStoreState extends AuthSessionState, WalletStatus {
  setToken: (token: string | null) => void;
  setUser: (user: AuthUser | null) => void;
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
          set(authSessionPatch({ type: "token", token }));
        },

        setUser: (user: AuthUser | null) => {
          set(authSessionPatch({ type: "user", user }));
        },

        setLoading: (loading: boolean) => {
          set(authSessionPatch({ type: "loading", loading }));
        },

        setHasLinkedWallet: (linked: boolean) => {
          set({ hasLinkedWallet: linked });
        },

        signOut: async () => {
          await endAuthSession();
          set({
            ...authSessionPatch({ type: "cleared" }),
            ...CLEARED_WALLET_STATUS,
            isLoading: false,
          });
        },

        refreshWalletStatus: async () => {
          set(await fetchWalletStatus());
        },

        initialize: () =>
          initializeAuthSession({
            emit: (event) => {
              if (event.type !== "cleared") {
                set(authSessionPatch(event));
                return;
              }
              set({ ...authSessionPatch(event), ...CLEARED_WALLET_STATUS });
            },
            refreshWallets: () => get().refreshWalletStatus(),
          }),
      }),
      {
        name: "auth-store",
        partialize: (state): PersistedAuthState => selectPersistedAuthState(state),
        merge: (persisted, current) => mergePersistedAuthState(persisted, current),
        onRehydrateStorage: () => (state) => {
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
