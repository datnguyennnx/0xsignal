import { withViewTransition } from "./view-transition";

export type ThemeMode = "dark" | "light";

export type ThemePreference = ThemeMode | "system";

export const THEME_STORAGE_KEY = "vite-ui-theme";

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "dark" || value === "light" || value === "system";
}

export function readThemePreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

export function writeThemePreference(theme: ThemePreference): void {
  localStorage.setItem(THEME_STORAGE_KEY, theme);
}

export function getSystemTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function resolveThemeMode(state: {
  theme: ThemePreference;
  systemTheme: ThemeMode;
}): ThemeMode {
  return state.theme === "system" ? state.systemTheme : state.theme;
}

function writeRootTheme(theme: ThemeMode): void {
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(theme);
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  const canvas = getComputedStyle(root).getPropertyValue("--surface-canvas").trim();
  if (canvas === "") return;
  for (const meta of root.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = canvas;
  }
}

/**
 * The only DOM write for a palette swap. `commit` carries the React state that
 * drives the toggle, so the snapshots and the icon agree on one theme.
 *
 * The swap is a page-sized cross-fade, so it runs through the shared view
 * transition owner with the default `page` scope: the root snapshots carry it
 * and the settle cleanup stays in one place.
 *
 * `writeRootTheme` runs synchronously inside the transition callback, so the
 * new snapshot is painted from the new palette even though React commits the
 * state update afterwards; every theme consumer reads that new state, never the
 * old one.
 */
export function applyTheme(
  theme: ThemeMode,
  commit: () => void,
  options?: { animate?: boolean },
): void {
  if (typeof document === "undefined") {
    commit();
    return;
  }

  withViewTransition(
    () => {
      commit();
      writeRootTheme(theme);
    },
    { animate: options?.animate },
  );
}

export function applyThemePreference(
  theme: ThemePreference,
  systemTheme: ThemeMode,
  commit: () => void,
  options?: { animate?: boolean },
): void {
  applyTheme(resolveThemeMode({ theme, systemTheme }), commit, options);
}
