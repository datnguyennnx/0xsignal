import { DEFAULT_APPEARANCE, DEFAULT_MATERIAL, MATERIAL_PRESETS } from "@/lib/appearance";
import { useAppearanceStore } from "@/stores/use-appearance-store";
import { useAppStore } from "@/stores/use-app-store";
import { useLayoutStore } from "@/stores/use-layout-store";

import {
  SETTINGS_ALL_SCREENS,
  SETTINGS_ITEMS,
  THEME_CHOICES,
  type SettingsAction,
  type SettingsChoiceField,
  type SettingsScreenId,
  type SettingsSliderField,
} from "./settings-definitions";

function optionValue<T extends { readonly value: string }>(
  options: readonly T[],
  value: string,
): T["value"] | undefined {
  return options.find((option) => option.value === value)?.value;
}

const writeTheme = (value: string): void => {
  const next = optionValue(THEME_CHOICES, value);
  if (next !== undefined) useAppStore.getState().setTheme(next);
};

const writeDensity = (value: string): void => {
  const next = optionValue(SETTINGS_ITEMS.density.options, value);
  if (next !== undefined) useAppearanceStore.getState().update({ density: next });
};

const writeUiScale = (value: string): void => {
  const next = optionValue(SETTINGS_ITEMS.uiScale.options, value);
  if (next !== undefined) useAppearanceStore.getState().update({ uiScale: next });
};

const writeRadius = (value: string): void => {
  const next = optionValue(SETTINGS_ITEMS.radius.options, value);
  if (next !== undefined) useAppearanceStore.getState().update({ radius: next });
};

const writeMarketColors = (value: string): void => {
  const next = optionValue(SETTINGS_ITEMS.marketColors.options, value);
  if (next !== undefined) useAppearanceStore.getState().update({ marketColors: next });
};

const writeLightMotion = (value: string): void => {
  const next = optionValue(SETTINGS_ITEMS.lightMotion.options, value);
  if (next !== undefined) useAppearanceStore.getState().update({ lightMotion: next });
};

const writeMaterialPreset = (value: string): void => {
  const next = optionValue(SETTINGS_ITEMS.materialPreset.options, value);
  if (next !== undefined) useAppearanceStore.getState().setMaterialPreset(next);
};

const CHOICE_WRITERS: Record<SettingsChoiceField, (value: string) => void> = {
  theme: writeTheme,
  density: writeDensity,
  uiScale: writeUiScale,
  radius: writeRadius,
  marketColors: writeMarketColors,
  lightMotion: writeLightMotion,
  materialPreset: writeMaterialPreset,
};

export function applyChoiceValue(field: SettingsChoiceField, value: string): void {
  CHOICE_WRITERS[field](value);
}

const SLIDER_WRITERS: Record<SettingsSliderField, (value: number) => void> = {
  materialAlpha: (value) => {
    useAppearanceStore.getState().update({ materialAlpha: value });
  },
  materialBlur: (value) => {
    useAppearanceStore.getState().update({ materialBlur: value });
  },
  materialSaturation: (value) => {
    useAppearanceStore.getState().update({ materialSaturation: value });
  },
  materialTint: (value) => {
    useAppearanceStore.getState().update({ materialTint: value });
  },
  materialSpecular: (value) => {
    useAppearanceStore.getState().update({ materialSpecular: value });
  },
  materialRefraction: (value) => {
    useAppearanceStore.getState().update({ materialRefraction: value });
  },
  materialEdge: (value) => {
    useAppearanceStore.getState().update({ materialEdge: value });
  },
  materialSheen: (value) => {
    useAppearanceStore.getState().update({ materialSheen: value });
  },
  scrim: (value) => {
    useAppearanceStore.getState().update({ scrim: value });
  },
  sunAzimuth: (value) => {
    useAppearanceStore.getState().update({ sunAzimuth: value });
  },
  sunElevation: (value) => {
    useAppearanceStore.getState().update({ sunElevation: value });
  },
  ambientIntensity: (value) => {
    useAppearanceStore.getState().update({ ambientIntensity: value });
  },
  noise: (value) => {
    useAppearanceStore.getState().update({ noise: value });
  },
};

export function applySliderValue(field: SettingsSliderField, value: number): void {
  SLIDER_WRITERS[field](value);
}

export function useSettingsSliderValue(field: SettingsSliderField): number | undefined {
  return useAppearanceStore((state) => state[field]);
}

const resetDisplay = (): void => {
  useAppearanceStore.getState().update({
    density: DEFAULT_APPEARANCE.density,
    uiScale: DEFAULT_APPEARANCE.uiScale,
    radius: DEFAULT_APPEARANCE.radius,
    marketColors: DEFAULT_APPEARANCE.marketColors,
  });
};

const resetMaterial = (): void => {
  useAppearanceStore.getState().update({ lightMotion: DEFAULT_APPEARANCE.lightMotion });
  useAppearanceStore.getState().setMaterialPreset(DEFAULT_APPEARANCE.materialPreset);
};

function materialBase() {
  const preset = useAppearanceStore.getState().materialPreset;
  return preset === "custom" ? DEFAULT_MATERIAL : MATERIAL_PRESETS[preset];
}

const resetMaterialSurface = (): void => {
  const base = materialBase();
  useAppearanceStore.getState().update({
    materialAlpha: base.materialAlpha,
    materialBlur: base.materialBlur,
    materialSaturation: base.materialSaturation,
    materialTint: base.materialTint,
    scrim: base.scrim,
  });
};

const resetMaterialOptics = (): void => {
  const base = materialBase();
  useAppearanceStore.getState().update({
    materialSpecular: base.materialSpecular,
    materialRefraction: base.materialRefraction,
    materialEdge: base.materialEdge,
    materialSheen: base.materialSheen,
  });
};

const resetLighting = (): void => {
  useAppearanceStore.getState().update({
    sunAzimuth: DEFAULT_APPEARANCE.sunAzimuth,
    sunElevation: DEFAULT_APPEARANCE.sunElevation,
    ambientIntensity: DEFAULT_APPEARANCE.ambientIntensity,
    noise: DEFAULT_APPEARANCE.noise,
  });
};

export const RESET_ALL_SETTINGS: SettingsAction = {
  id: "reset-all",
  type: "action",
  label: "Reset all settings",
  run: () => {
    useAppearanceStore.getState().reset();
    useAppStore.getState().setTheme("system");
    useLayoutStore.getState().resetLayout();
  },
};

const SCREEN_RESET_RUNNERS: Record<SettingsScreenId, () => void> = {
  display: resetDisplay,
  material: resetMaterial,
  "material-surface": resetMaterialSurface,
  "material-optics": resetMaterialOptics,
  lighting: resetLighting,
};

function resetActionFor(id: SettingsScreenId): SettingsAction {
  const screen = SETTINGS_ALL_SCREENS.find((candidate) => candidate.id === id);
  if (screen === undefined) throw new Error(`Missing settings screen: ${id}`);
  return {
    id: `reset-${id}`,
    type: "action",
    label: screen.resetLabel,
    run: SCREEN_RESET_RUNNERS[id],
  };
}

export const SETTINGS_SCREEN_RESETS: Readonly<Record<SettingsScreenId, SettingsAction>> = {
  display: resetActionFor("display"),
  material: resetActionFor("material"),
  "material-surface": resetActionFor("material-surface"),
  "material-optics": resetActionFor("material-optics"),
  lighting: resetActionFor("lighting"),
};
