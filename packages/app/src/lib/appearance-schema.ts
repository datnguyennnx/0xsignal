import { isRecord } from "@/core/utils/identity";
import { SUN, SUN_GAINS, SUN_ROLES, type LightMotion, type SunRole } from "./light/sun";

export const APPEARANCE_STORAGE_KEY = "0xsignal.appearance.v1";
export const APPEARANCE_STORAGE_VERSION = 4;

export type { LightMotion, SunRole };

export type AppearanceMode = "light" | "dark";

export type DensityPreset = "compact" | "comfortable" | "spacious";
export type UiScalePreset = "small" | "default" | "large" | "xl";
export type RadiusPreset = "sharp" | "default" | "round";
export type MarketColorsPreset = "default" | "swapped" | "colorblind";
export type WallpaperPreset = "none" | "sage";
export type MaterialPresetName = "clear" | "frosted" | "liquid" | "satin" | "smoked";
export type MaterialPreset = MaterialPresetName | "custom";

export interface WallpaperPrefs {
  preset: WallpaperPreset;
}

export interface AppearancePrefs {
  wallpaper: WallpaperPrefs;
  density: DensityPreset;
  uiScale: UiScalePreset;
  radius: RadiusPreset;
  marketColors: MarketColorsPreset;
  lightMotion: LightMotion;
  sunAzimuth: number;
  sunElevation: number;
  parallax: Record<SunRole, number>;
  ambientIntensity: number;
  noise: number;
}

export interface MaterialPresetPrefs {
  materialPreset: MaterialPreset;
}

export const MATERIAL_KEYS = [
  "materialAlpha",
  "materialBlur",
  "materialSaturation",
  "materialTint",
  "materialSpecular",
  "materialRefraction",
  "materialEdge",
  "materialSheen",
  "scrim",
] as const;

type MaterialKey = (typeof MATERIAL_KEYS)[number];

interface MaterialBasePrefs {
  materialAlpha: number;
  materialBlur: number;
  materialEdge: number;
  materialSheen: number;
  scrim: number;
}

interface MaterialSliderPrefs {
  materialSaturation?: number;
  materialTint?: number;
  materialSpecular?: number;
  materialRefraction?: number;
}

export type MaterialPrefs = MaterialBasePrefs & MaterialSliderPrefs;

type ResolvedMaterial = Record<MaterialKey, number>;

export type ResolvedAppearance = AppearancePrefs & MaterialPresetPrefs & ResolvedMaterial;

export type PersistedAppearance = AppearancePrefs & MaterialPresetPrefs & Partial<MaterialPrefs>;

export const MATERIAL_PRESETS: Record<MaterialPresetName, ResolvedMaterial> = {
  clear: {
    materialAlpha: 0.12,
    materialBlur: 0,
    materialSaturation: 1,
    materialTint: 0.04,
    materialSpecular: 0.8,
    materialRefraction: 0.15,
    materialEdge: 1,
    materialSheen: 0.6,
    scrim: 0.6,
  },
  frosted: {
    materialAlpha: 0.4,
    materialBlur: 24,
    materialSaturation: 1.4,
    materialTint: 0.12,
    materialSpecular: 1,
    materialRefraction: 0.35,
    materialEdge: 1,
    materialSheen: 1,
    scrim: 1,
  },
  liquid: {
    materialAlpha: 0.32,
    materialBlur: 18,
    materialSaturation: 1.8,
    materialTint: 0.16,
    materialSpecular: 1.25,
    materialRefraction: 0.7,
    materialEdge: 1,
    materialSheen: 1.2,
    scrim: 0.9,
  },
  satin: {
    materialAlpha: 0.5,
    materialBlur: 30,
    materialSaturation: 1.1,
    materialTint: 0.14,
    materialSpecular: 0.7,
    materialRefraction: 0.2,
    materialEdge: 0.9,
    materialSheen: 1.4,
    scrim: 1.2,
  },
  smoked: {
    materialAlpha: 0.62,
    materialBlur: 20,
    materialSaturation: 1.2,
    materialTint: 0.22,
    materialSpecular: 1.1,
    materialRefraction: 0.3,
    materialEdge: 1.1,
    materialSheen: 0.9,
    scrim: 1.6,
  },
};

export const DEFAULT_APPEARANCE: AppearancePrefs & MaterialPresetPrefs = {
  wallpaper: { preset: "sage" },
  density: "comfortable",
  uiScale: "default",
  radius: "default",
  marketColors: "default",
  lightMotion: "subtle",
  materialPreset: "frosted",
  sunAzimuth: SUN.bearing,
  sunElevation: SUN.elevation,
  parallax: { ...SUN_GAINS },
  ambientIntensity: 0.55,
  noise: 1,
};

export const DEFAULT_MATERIAL: ResolvedMaterial = { ...MATERIAL_PRESETS.frosted };

interface NumericSpec {
  min: number;
  max: number;
}

export const AMBIENT_SPEC: NumericSpec = { min: 0, max: 1.5 };
export const NOISE_SPEC: NumericSpec = { min: 0, max: 1.5 };
export const MATERIAL_SPEC: Record<MaterialKey, NumericSpec> = {
  materialAlpha: { min: 0.1, max: 1.2 },
  materialBlur: { min: 0, max: 32 },
  materialSaturation: { min: 0.5, max: 2 },
  materialTint: { min: 0, max: 0.35 },
  materialSpecular: { min: 0, max: 2 },
  materialRefraction: { min: 0, max: 1 },
  materialEdge: { min: 0, max: 1.6 },
  materialSheen: { min: 0, max: 1.6 },
  scrim: { min: 0, max: 2 },
};
export const SUN_AZIMUTH_SPEC: NumericSpec = { min: 0, max: 359 };
export const SUN_ELEVATION_SPEC: NumericSpec = { min: 4, max: 80 };
export const PARALLAX_SPEC: NumericSpec = { min: 0, max: 2 };

const DENSITY: readonly DensityPreset[] = ["compact", "comfortable", "spacious"];
const UI_SCALE: readonly UiScalePreset[] = ["small", "default", "large", "xl"];
const RADIUS: readonly RadiusPreset[] = ["sharp", "default", "round"];
const MARKET_COLORS: readonly MarketColorsPreset[] = ["default", "swapped", "colorblind"];
const LIGHT_MOTION: readonly LightMotion[] = ["off", "subtle", "full"];
const WALLPAPER: readonly WallpaperPreset[] = ["none", "sage"];
const MATERIAL_PRESET_NAMES: readonly MaterialPresetName[] = [
  "clear",
  "frosted",
  "liquid",
  "satin",
  "smoked",
];
const MATERIAL_PRESETS_ALL: readonly MaterialPreset[] = [...MATERIAL_PRESET_NAMES, "custom"];

const GLASS_TO_MATERIAL: Record<string, MaterialPresetName> = {
  clear: "clear",
  frosted: "frosted",
  balanced: "frosted",
};

const AMBIENT_INTENSITY: Record<string, number> = { off: 0, subtle: 0.55, vivid: 1.25 };

const GLASS_KNOBS = {
  glassAlpha: "materialAlpha",
  glassBlur: "materialBlur",
  glassEdge: "materialEdge",
  glassSaturate: "materialSaturation",
  glassBrightness: "materialSheen",
} as const;

const includes = <T extends string>(allowed: readonly T[], value: unknown): value is T =>
  typeof value === "string" && allowed.some((candidate) => candidate === value);

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  includes(allowed, value) ? value : fallback;

export const clampToSpec = (value: unknown, spec: NumericSpec, fallback: number): number => {
  const base = typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.min(spec.max, Math.max(spec.min, base));
};

const readParallax = (value: unknown): Record<SunRole, number> => {
  const raw = isRecord(value) ? value : {};
  const parallax: Record<SunRole, number> = { ...SUN_GAINS };
  for (const role of SUN_ROLES) {
    parallax[role] = clampToSpec(raw[role], PARALLAX_SPEC, SUN_GAINS[role]);
  }
  return parallax;
};

export function sanitizeWallpaper(value: unknown): WallpaperPrefs {
  const raw = isRecord(value) ? value : {};
  return { preset: pick(raw.preset, WALLPAPER, DEFAULT_APPEARANCE.wallpaper.preset) };
}

const readAmbientIntensity = (raw: Record<string, unknown>): number => {
  const preset = raw.ambient;
  return typeof preset === "string" && preset in AMBIENT_INTENSITY
    ? AMBIENT_INTENSITY[preset]
    : DEFAULT_APPEARANCE.ambientIntensity;
};

export function sanitizeAppearance(value: unknown): AppearancePrefs & MaterialPresetPrefs {
  const raw = isRecord(value) ? value : {};

  return {
    wallpaper: sanitizeWallpaper(raw.wallpaper),
    density: pick(raw.density, DENSITY, DEFAULT_APPEARANCE.density),
    uiScale: pick(raw.uiScale, UI_SCALE, DEFAULT_APPEARANCE.uiScale),
    radius: pick(raw.radius, RADIUS, DEFAULT_APPEARANCE.radius),
    marketColors: pick(raw.marketColors, MARKET_COLORS, DEFAULT_APPEARANCE.marketColors),
    lightMotion: pick(raw.lightMotion, LIGHT_MOTION, DEFAULT_APPEARANCE.lightMotion),
    materialPreset: pick(
      raw.materialPreset,
      MATERIAL_PRESETS_ALL,
      DEFAULT_APPEARANCE.materialPreset,
    ),
    sunAzimuth: clampToSpec(raw.sunAzimuth, SUN_AZIMUTH_SPEC, DEFAULT_APPEARANCE.sunAzimuth),
    sunElevation: clampToSpec(
      raw.sunElevation,
      SUN_ELEVATION_SPEC,
      DEFAULT_APPEARANCE.sunElevation,
    ),
    parallax: readParallax(raw.parallax),
    ambientIntensity: clampToSpec(raw.ambientIntensity, AMBIENT_SPEC, readAmbientIntensity(raw)),
    noise: clampToSpec(raw.noise, NOISE_SPEC, DEFAULT_APPEARANCE.noise),
  };
}

export function sanitizeMaterial(value: unknown): ResolvedMaterial {
  const raw = isRecord(value) ? value : {};
  const material: ResolvedMaterial = { ...DEFAULT_MATERIAL };
  for (const key of MATERIAL_KEYS) {
    material[key] = clampToSpec(raw[key], MATERIAL_SPEC[key], DEFAULT_MATERIAL[key]);
  }
  return material;
}

export function migrateAppearance(value: unknown): ResolvedAppearance {
  const raw = isRecord(value) ? value : {};
  const stored = includes(MATERIAL_PRESETS_ALL, raw.materialPreset)
    ? raw.materialPreset
    : undefined;
  const glass = typeof raw.glass === "string" ? GLASS_TO_MATERIAL[raw.glass] : undefined;
  const hasSliders = MATERIAL_KEYS.some((key) => key in raw);
  const materialPreset: MaterialPreset = stored ?? glass ?? (hasSliders ? "custom" : "frosted");
  const named = stored ?? glass;
  const base =
    named === undefined || named === "custom" ? DEFAULT_MATERIAL : MATERIAL_PRESETS[named];
  const material: ResolvedMaterial = { ...base };
  for (const [glassKey, key] of Object.entries(GLASS_KNOBS)) {
    if (glassKey in raw) material[key] = clampToSpec(raw[glassKey], MATERIAL_SPEC[key], base[key]);
  }
  for (const key of MATERIAL_KEYS) {
    if (key in raw) material[key] = clampToSpec(raw[key], MATERIAL_SPEC[key], base[key]);
  }
  return { ...sanitizeAppearance(raw), materialPreset, ...material };
}

export function selectPersistedAppearance(
  state: Partial<AppearancePrefs> & Partial<MaterialPresetPrefs> & Partial<MaterialPrefs>,
): PersistedAppearance {
  return { ...sanitizeAppearance(state), ...sanitizeMaterial(state) };
}
