import { create } from "zustand";
import { persist, subscribeWithSelector } from "zustand/middleware";
import {
  applyThemePreference,
  getSystemTheme,
  isThemePreference,
  readThemePreference,
  resolveThemeMode,
  writeThemePreference,
  type ThemeMode,
  type ThemePreference,
} from "@/lib/apply-theme";
import { queryClient } from "@/lib/query-client";
import { queryKeys } from "@/lib/query-keys";

export { resolveThemeMode };

export const CONNECT_WALLET_KEYS = {
  nav: "user-nav",
  portfolioPositions: "portfolio-positions",
  tradePositionManagement: "trade-position-management",
  tradeOrderForm: "trade-order-form",
  tradeMarginMode: "trade-margin-mode",
  tradeAdjustLeverage: "trade-adjust-leverage",
  settingsApiConsole: "settings-api-console",
} as const;

export type ConnectWalletKey = (typeof CONNECT_WALLET_KEYS)[keyof typeof CONNECT_WALLET_KEYS];

/**
 * Earlier versions persisted `activeAddress`/`viewedAddress`. They are deliberately
 * dropped here: a viewed wallet must never survive into the next session, because
 * the store has no way to prove it belongs to the connected account.
 */
export function migratePersistedAppState(value: unknown): { theme: ThemePreference } {
  if (typeof value !== "object" || value === null) return { theme: "system" };
  const theme = "theme" in value ? value.theme : undefined;
  if (!isThemePreference(theme)) return { theme: "system" };
  if (theme === "dark" && readThemePreference() !== "dark") return { theme: "system" };
  return { theme };
}

/** Only the theme is durable; addresses belong to the session or the route. */
export function selectPersistedAppState(state: { theme: ThemePreference }): {
  theme: ThemePreference;
} {
  return { theme: state.theme };
}

function applyResolvedTheme(
  state: { theme: ThemePreference; systemTheme: ThemeMode },
  animate: boolean,
): void {
  if (typeof document === "undefined") return;
  if (document.documentElement.dataset.theme === resolveThemeMode(state)) return;
  applyThemePreference(state.theme, state.systemTheme, () => {}, { animate });
}

/** Keep in sync with backend MARKET_SCHEMA_VERSION (cache.ts). Bump when payload shape changes. */
const FRONTEND_MARKET_SCHEMA_VERSION = 2;
const MARKET_SCHEMA_KEY = "0xsignal_market_schema_version";

export interface AppStoreState {
  theme: ThemePreference;
  systemTheme: ThemeMode;
  connectWalletOpen: Partial<Record<ConnectWalletKey, boolean>>;
  dirtyFormPaths: Set<string>;

  setTheme: (theme: ThemePreference) => void;
  setSystemTheme: (sys: ThemeMode) => void;
  openConnectWallet: (key: ConnectWalletKey) => void;
  closeConnectWallet: (key: ConnectWalletKey) => void;
  isConnectWalletOpen: (key: ConnectWalletKey) => boolean;
  markDirty: (path: string) => void;
  markClean: (path: string) => void;
  hasUnsavedChanges: () => boolean;
  checkSchemaVersion: () => void;
}

export const useAppStore = create<AppStoreState>()(
  subscribeWithSelector(
    persist(
      (set, get) => {
        const initialSystemTheme = getSystemTheme();
        const initialTheme = readThemePreference();

        return {
          theme: initialTheme,
          systemTheme: initialSystemTheme,
          connectWalletOpen: {},
          dirtyFormPaths: new Set<string>(),

          setTheme: (newTheme: ThemePreference) => {
            writeThemePreference(newTheme);
            set({ theme: newTheme });
          },

          setSystemTheme: (sys: ThemeMode) => {
            set({ systemTheme: sys });
          },

          openConnectWallet: (key: ConnectWalletKey) => {
            set((state) => ({
              connectWalletOpen: { ...state.connectWalletOpen, [key]: true },
            }));
          },

          closeConnectWallet: (key: ConnectWalletKey) => {
            set((state) => ({
              connectWalletOpen: { ...state.connectWalletOpen, [key]: false },
            }));
          },

          isConnectWalletOpen: (key: ConnectWalletKey) => {
            return get().connectWalletOpen[key] ?? false;
          },

          markDirty: (path: string) => {
            set((state) => ({
              dirtyFormPaths: new Set([...state.dirtyFormPaths, path]),
            }));
          },

          markClean: (path: string) => {
            set((state) => {
              const next = new Set(state.dirtyFormPaths);
              next.delete(path);
              return { dirtyFormPaths: next };
            });
          },

          hasUnsavedChanges: () => {
            return get().dirtyFormPaths.size > 0;
          },

          checkSchemaVersion: () => {
            const stored = localStorage.getItem(MARKET_SCHEMA_KEY);
            if (stored !== String(FRONTEND_MARKET_SCHEMA_VERSION)) {
              queryClient.removeQueries({ queryKey: queryKeys.market.all });
              void queryClient.invalidateQueries({ queryKey: queryKeys.market.all });
              localStorage.setItem(MARKET_SCHEMA_KEY, String(FRONTEND_MARKET_SCHEMA_VERSION));
            }
          },
        };
      },
      {
        name: "0xsignal-app-store",
        version: 3,
        partialize: (state) => selectPersistedAppState(state),
        migrate: (persistedState) => migratePersistedAppState(persistedState),
        onRehydrateStorage: () => {
          return (state) => {
            if (!state) return;
            applyResolvedTheme(state, false);
          };
        },
      },
    ),
  ),
);

useAppStore.subscribe((state, previous) => {
  if (state.theme !== previous.theme) {
    applyResolvedTheme(state, true);
    return;
  }
  if (state.systemTheme !== previous.systemTheme) {
    applyResolvedTheme(state, false);
  }
});

let appStoreInitialized = false;

export function initAppStore(): void {
  if (appStoreInitialized || typeof window === "undefined") return;
  appStoreInitialized = true;

  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  mediaQuery.addEventListener("change", (e) => {
    useAppStore.getState().setSystemTheme(e.matches ? "dark" : "light");
  });

  window.addEventListener("beforeunload", (e) => {
    if (useAppStore.getState().hasUnsavedChanges()) {
      e.preventDefault();
    }
  });
}
