export {
  AMBIENT_SPEC,
  APPEARANCE_STORAGE_KEY,
  APPEARANCE_STORAGE_VERSION,
  DEFAULT_APPEARANCE,
  DEFAULT_MATERIAL,
  MATERIAL_KEYS,
  MATERIAL_PRESETS,
  MATERIAL_SPEC,
  NOISE_SPEC,
  SUN_AZIMUTH_SPEC,
  SUN_ELEVATION_SPEC,
  migrateAppearance,
  sanitizeAppearance,
  sanitizeMaterial,
  sanitizeWallpaper,
  selectPersistedAppearance,
} from "./appearance-schema";
export type {
  AppearancePrefs,
  DensityPreset,
  LightMotion,
  MarketColorsPreset,
  MaterialPreset,
  MaterialPresetPrefs,
  MaterialPrefs,
  RadiusPreset,
  SunRole,
  UiScalePreset,
  WallpaperPrefs,
} from "./appearance-schema";
export { appearanceCssVars, materialCssVars } from "./appearance-css";
export {
  applyAppearance,
  applyMaterial,
  initAppearance,
  readStoredAppearance,
} from "./appearance-dom";
