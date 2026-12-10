import { isRecord } from "@/core/utils/identity";

import { appearanceCssVars, materialCssVars } from "./appearance-css";
import {
  APPEARANCE_STORAGE_KEY,
  DEFAULT_APPEARANCE,
  DEFAULT_MATERIAL,
  migrateAppearance,
  sanitizeAppearance,
  type AppearanceMode,
  type AppearancePrefs,
  type MaterialPrefs,
  type ResolvedAppearance,
} from "./appearance-schema";

let appliedMode: AppearanceMode = "light";
let appliedAppearance: AppearancePrefs | null = null;

const appliedVars = new WeakMap<HTMLElement, Map<string, string>>();

const writtenVarsFor = (root: HTMLElement): Map<string, string> => {
  const existing = appliedVars.get(root);
  if (existing !== undefined) return existing;
  const created = new Map<string, string>();
  appliedVars.set(root, created);
  return created;
};

const writeVars = (root: HTMLElement, vars: Record<string, string>): void => {
  const written = writtenVarsFor(root);
  for (const [name, value] of Object.entries(vars)) {
    if (written.get(name) === value) continue;
    written.set(name, value);
    root.style.setProperty(name, value);
  }
};

export function applyAppearance(prefs: AppearancePrefs, mode: AppearanceMode = appliedMode): void {
  if (typeof document === "undefined") return;
  appliedMode = mode;
  appliedAppearance = prefs;
  const root = document.documentElement;

  writeVars(root, appearanceCssVars(prefs, mode));

  if (root.dataset.density !== prefs.density) root.dataset.density = prefs.density;
  if (root.dataset.radius !== prefs.radius) root.dataset.radius = prefs.radius;
  if (root.dataset.marketColors !== prefs.marketColors) {
    root.dataset.marketColors = prefs.marketColors;
  }
  if (root.dataset.lightMotion !== prefs.lightMotion) {
    root.dataset.lightMotion = prefs.lightMotion;
  }

  if (prefs.uiScale === "default") {
    if (root.dataset.uiScale !== undefined) delete root.dataset.uiScale;
  } else if (root.dataset.uiScale !== prefs.uiScale) {
    root.dataset.uiScale = prefs.uiScale;
  }
}

export function applyMaterial(material: MaterialPrefs): void {
  if (typeof document === "undefined") return;
  writeVars(document.documentElement, materialCssVars(material));
}

const applyMode = (mode: AppearanceMode): void => {
  if (mode === appliedMode) return;
  appliedMode = mode;
  if (appliedAppearance !== null) applyAppearance(appliedAppearance, mode);
};

export interface AppearanceModeSource {
  readonly current: () => AppearanceMode;
  readonly subscribe: (listener: (mode: AppearanceMode) => void) => void;
}

let watchingMode = false;

const watchMode = (source: AppearanceModeSource): void => {
  if (watchingMode || typeof window === "undefined") return;
  watchingMode = true;
  source.subscribe(applyMode);
};

const defaultResolvedAppearance = (): ResolvedAppearance => ({
  ...sanitizeAppearance(DEFAULT_APPEARANCE),
  ...DEFAULT_MATERIAL,
});

const parseStoredAppearance = (raw: string | null): ResolvedAppearance => {
  if (raw === null) return defaultResolvedAppearance();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return defaultResolvedAppearance();
    return migrateAppearance("state" in parsed ? parsed.state : parsed);
  } catch {
    return defaultResolvedAppearance();
  }
};

let storedSnapshot: { raw: string | null; value: ResolvedAppearance } | null = null;

export function readStoredAppearance(): ResolvedAppearance {
  let raw: string | null;
  try {
    raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
  } catch {
    return defaultResolvedAppearance();
  }
  if (storedSnapshot !== null && storedSnapshot.raw === raw) return storedSnapshot.value;
  const value = parseStoredAppearance(raw);
  storedSnapshot = { raw, value };
  return value;
}

export function initAppearance(source: AppearanceModeSource): void {
  if (typeof document === "undefined") return;
  const stored = readStoredAppearance();
  applyAppearance(stored, source.current());
  applyMaterial(stored);
  watchMode(source);
}
