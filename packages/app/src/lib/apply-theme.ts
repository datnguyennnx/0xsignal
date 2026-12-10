import { isViewTransition, VIEW_TRANSITION_ATTR } from "./view-transition";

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
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * The only DOM write for a palette swap. `commit` carries the React state that
 * drives the toggle, so the snapshots and the icon agree on one theme.
 *
 * The transition start stays local rather than reusing `withViewTransition`:
 * the store is eager and clears its own attribute after the commit, while the
 * overlay helper owns the lazy route path. Only the guard is shared.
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

  const update = () => {
    commit();
    writeRootTheme(theme);
  };

  const start: unknown = Reflect.get(document, "startViewTransition");
  if (options?.animate === false || prefersReducedMotion() || typeof start !== "function") {
    update();
    return;
  }

  const root = document.documentElement;
  root.dataset.viewTransition = "active";
  const transition: unknown = Reflect.apply(start, document, [update]);
  const finished = isViewTransition(transition) ? transition.finished : Promise.resolve();
  void finished
    .catch(() => {})
    .finally(() => {
      root.removeAttribute(VIEW_TRANSITION_ATTR);
    });
}

export function applyThemePreference(
  theme: ThemePreference,
  systemTheme: ThemeMode,
  commit: () => void,
  options?: { animate?: boolean },
): void {
  applyTheme(resolveThemeMode({ theme, systemTheme }), commit, options);
}
