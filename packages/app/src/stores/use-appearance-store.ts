import { create } from "zustand";
import { persist } from "zustand/middleware";

import {
  APPEARANCE_STORAGE_KEY,
  APPEARANCE_STORAGE_VERSION,
  DEFAULT_APPEARANCE,
  DEFAULT_MATERIAL,
  MATERIAL_PRESETS,
  applyAppearance,
  applyMaterial,
  sanitizeAppearance,
  sanitizeMaterial,
  sanitizeWallpaper,
  selectPersistedAppearance,
  type AppearancePrefs,
  type MaterialPreset,
  type MaterialPresetPrefs,
  type MaterialPrefs,
  type SunRole,
  type WallpaperPrefs,
} from "@/lib/appearance";
import { appearanceStorage } from "@/lib/appearance-persist";

export { flushAppearanceStorage } from "@/lib/appearance-persist";

interface AppearancePatch
  extends Partial<Omit<AppearancePrefs, "wallpaper" | "parallax">>, Partial<MaterialPrefs> {
  wallpaper?: Partial<WallpaperPrefs>;
  parallax?: Partial<Record<SunRole, number>>;
}

export interface AppearanceStoreState extends AppearancePrefs, MaterialPresetPrefs, MaterialPrefs {
  update: (patch: AppearancePatch) => void;
  setWallpaper: (patch: Partial<WallpaperPrefs>) => void;
  setMaterialPreset: (preset: MaterialPreset) => void;
  reset: () => void;
}

const mergePrefs = (
  state: AppearanceStoreState,
  patch: AppearancePatch,
): AppearancePrefs & MaterialPresetPrefs & MaterialPrefs => {
  const next = {
    ...state,
    ...patch,
    wallpaper:
      patch.wallpaper === undefined ? state.wallpaper : { ...state.wallpaper, ...patch.wallpaper },
    parallax:
      patch.parallax === undefined ? state.parallax : { ...state.parallax, ...patch.parallax },
  };
  return { ...sanitizeAppearance(next), ...sanitizeMaterial(next) };
};

const defaultPrefs = (): AppearancePrefs & MaterialPresetPrefs & MaterialPrefs => ({
  ...sanitizeAppearance(DEFAULT_APPEARANCE),
  ...DEFAULT_MATERIAL,
});

export const useAppearanceStore = create<AppearanceStoreState>()(
  persist(
    (set) => {
      const reset = (): void => {
        set(defaultPrefs());
      };
      return {
        ...defaultPrefs(),
        update: (patch) => {
          set((state) => mergePrefs(state, patch));
        },
        setWallpaper: (patch) => {
          set((state) => ({
            wallpaper: sanitizeWallpaper({ ...state.wallpaper, ...patch }),
          }));
        },
        setMaterialPreset: (preset) => {
          set(
            preset === "custom"
              ? { materialPreset: "custom" }
              : { materialPreset: preset, ...MATERIAL_PRESETS[preset] },
          );
        },
        reset,
      };
    },
    {
      name: APPEARANCE_STORAGE_KEY,
      version: APPEARANCE_STORAGE_VERSION,
      storage: appearanceStorage,
      partialize: (state) => selectPersistedAppearance(state),
    },
  ),
);

useAppearanceStore.subscribe((state) => {
  applyAppearance(state);
  applyMaterial(state);
});
