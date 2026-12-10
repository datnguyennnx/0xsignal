/// <reference types="bun-types" />
import { beforeEach, describe, expect, test } from "bun:test";

import "../../test/setup";

import * as appearanceModule from "@/lib/appearance";

import {
  APPEARANCE_STORAGE_KEY,
  APPEARANCE_STORAGE_VERSION,
  DEFAULT_APPEARANCE,
  initAppearance,
} from "@/lib/appearance";
import { resolveThemeMode, useAppStore } from "@/stores/use-app-store";
import { useAppearanceStore, flushAppearanceStorage } from "./use-appearance-store";

const readStore = () => useAppearanceStore.getState();

const PRESET_NAMES = ["clear", "frosted", "liquid", "satin", "smoked"] as const;

interface MaterialStore {
  materialPreset: string;
  materialAlpha: number;
  materialBlur: number;
  materialSaturation: number;
  materialTint: number;
  materialSpecular: number;
  materialRefraction: number;
  materialEdge: number;
  materialSheen: number;
  scrim: number;
  update: (patch: Record<string, unknown>) => void;
  setMaterialPreset: (preset: string) => void;
}

const material = (): MaterialStore => readStore() as unknown as MaterialStore;

const presetTable = (): Record<string, Record<string, number>> => {
  const value = (appearanceModule as unknown as Record<string, unknown>).MATERIAL_PRESETS;
  if (typeof value !== "object" || value === null) throw new Error("MATERIAL_PRESETS missing");
  return value as Record<string, Record<string, number>>;
};

const materialKeys = (): string[] => {
  const value = (appearanceModule as unknown as Record<string, unknown>).MATERIAL_KEYS;
  if (!Array.isArray(value)) throw new Error("MATERIAL_KEYS missing");
  return value as string[];
};

const resetStore = (): void => {
  readStore().reset();
};

const root = (name: string): string => document.documentElement.style.getPropertyValue(name);

beforeEach(() => {
  flushAppearanceStorage();
  localStorage.clear();
  resetStore();
  flushAppearanceStorage();
  localStorage.clear();
  initAppearance({
    current: () => resolveThemeMode(useAppStore.getState()),
    subscribe: (listener) => {
      useAppStore.subscribe((state) => resolveThemeMode(state), listener);
    },
  });
});

describe("appearance store v4", () => {
  test("defaults mirror the liquid preset and the current light rig", () => {
    const state = readStore();
    const materialState = material();
    const liquid = presetTable().liquid;

    expect(materialState.materialPreset).toBe("liquid");
    for (const key of materialKeys()) {
      expect(materialState[key as keyof MaterialStore]).toBe(liquid[key]);
    }
    expect(root("--material-alpha")).toBe(String(liquid.materialAlpha));
    expect(root("--material-blur")).toBe(`${liquid.materialBlur}px`);
    expect(root("--material-saturate")).toBe(String(liquid.materialSaturation));
    expect(root("--material-tint-alpha")).toBe(String(liquid.materialTint));
    expect(root("--material-specular")).toBe(String(liquid.materialSpecular));
    expect(root("--material-refraction")).toBe(String(liquid.materialRefraction));
    expect(root("--material-sheen")).toBe(String(liquid.materialSheen));
    expect(root("--scrim-strength")).toBe(String(liquid.scrim));
    expect(state.wallpaper).toEqual({ preset: "sage" });
    expect(state.lightMotion).toBe("subtle");
    expect(state.sunAzimuth).toBe(348);
    expect(state.sunElevation).toBe(34);
    expect(state.parallax).toEqual(DEFAULT_APPEARANCE.parallax);
    expect(state.ambientIntensity).toBe(0.55);
    expect(state.noise).toBe(1);
  });

  test("selecting a preset commits in one store update", () => {
    const seen: string[] = [];
    const unsubscribe = useAppearanceStore.subscribe((state) => {
      seen.push((state as unknown as MaterialStore).materialPreset);
    });

    material().setMaterialPreset("liquid");
    unsubscribe();

    expect(seen).toEqual(["liquid"]);
  });

  test("each preset writes every material key and runtime token", () => {
    for (const name of PRESET_NAMES) {
      material().setMaterialPreset(name);
      const preset = presetTable()[name];

      expect(material().materialPreset).toBe(name);
      for (const key of materialKeys()) {
        expect(material()[key as keyof MaterialStore]).toBe(preset[key]);
      }
      expect(root("--material-blur")).toBe(`${preset.materialBlur}px`);
      expect(root("--material-saturate")).toBe(String(preset.materialSaturation));
      expect(root("--material-tint-alpha")).toBe(String(preset.materialTint));
      expect(root("--material-specular")).toBe(String(preset.materialSpecular));
      expect(root("--material-refraction")).toBe(String(preset.materialRefraction));
      expect(root("--scrim-strength")).toBe(String(preset.scrim));
      expect(root("--material-tint-rgb")).toBe("");
      expect(root("--scrim")).toBe("");
      expect(localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBeNull();
    }
  });

  test("a slider edit keeps the active preset and its scalar dials", () => {
    material().setMaterialPreset("liquid");
    const scrim = presetTable().liquid.scrim;
    expect(root("--material-tint-rgb")).toBe("");

    material().update({ materialBlur: 6, materialSaturation: 1.9, materialTint: 0.09 });

    expect(material().materialPreset).toBe("liquid");
    expect(material().materialBlur).toBe(6);
    expect(material().materialSaturation).toBe(1.9);
    expect(material().materialTint).toBe(0.09);
    expect(material().materialSpecular).toBe(presetTable().liquid.materialSpecular);
    expect(material().materialRefraction).toBe(presetTable().liquid.materialRefraction);
    expect(root("--scrim-strength")).toBe(String(scrim));
    expect(root("--material-tint-rgb")).toBe("");
  });

  test("update writes the light tokens on the root", () => {
    readStore().update({ sunAzimuth: 20, sunElevation: 60, ambientIntensity: 1.25 });

    expect(document.documentElement.style.getPropertyValue("--light-azimuth")).toBe("20deg");
    expect(document.documentElement.style.getPropertyValue("--light-sun-elevation")).toBe("60deg");
    expect(document.documentElement.style.getPropertyValue("--light-ambient")).toBe("1.25");
  });

  test("light motion writes its dataset", () => {
    readStore().update({ lightMotion: "full" });

    expect(readStore().lightMotion).toBe("full");
    expect(document.documentElement.dataset.lightMotion).toBe("full");
  });

  test("reset restores the rig, the sage wallpaper and named prefs", () => {
    readStore().update({ lightMotion: "off", sunAzimuth: 10, density: "compact" });
    readStore().setWallpaper({ preset: "none" });
    resetStore();

    expect(readStore().lightMotion).toBe(DEFAULT_APPEARANCE.lightMotion);
    expect(readStore().sunAzimuth).toBe(DEFAULT_APPEARANCE.sunAzimuth);
    expect(readStore().density).toBe(DEFAULT_APPEARANCE.density);
    expect(readStore().wallpaper).toEqual({ preset: "sage" });
    expect(material().materialPreset).toBe("liquid");
  });

  test("wallpaper keeps only the bundled presets", () => {
    readStore().setWallpaper({ preset: "none" });
    expect(readStore().wallpaper).toEqual({ preset: "none" });

    readStore().setWallpaper({ preset: "sage" });
    expect(readStore().wallpaper).toEqual({ preset: "sage" });
  });

  test("persists the v4 blob after the debounce, newest value wins", () => {
    readStore().update({ sunAzimuth: 10 });
    readStore().update({ sunAzimuth: 20 });

    expect(localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBeNull();
    flushAppearanceStorage();

    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (raw === null) throw new Error("appearance was not persisted");
    const saved = JSON.parse(raw) as {
      version: number;
      state: {
        materialPreset: string;
        materialBlur: number;
        sunAzimuth: number;
        ambient?: string;
        glass?: string;
      };
    };

    expect(saved.version).toBe(APPEARANCE_STORAGE_VERSION);
    expect(saved.state.sunAzimuth).toBe(20);
    expect(saved.state.materialPreset).toBe("liquid");
    expect(saved.state.materialBlur).toBe(presetTable().liquid.materialBlur);
    expect(saved.state.ambient).toBeUndefined();
    expect(saved.state.glass).toBeUndefined();
  });

  test("rehydrates a v3 blob with its glass choice and knobs", async () => {
    localStorage.setItem(
      APPEARANCE_STORAGE_KEY,
      JSON.stringify({
        version: 3,
        state: {
          glass: "clear",
          ambient: "vivid",
          density: "comfortable",
          uiScale: "default",
          radius: "default",
          marketColors: "default",
          glassAlpha: 0.9,
          glassBlur: 1.4,
          glassEdge: 1.1,
          glassSaturate: 1.2,
          glassBrightness: 1.04,
          ambientIntensity: 0.4,
          noise: 1,
        },
      }),
    );

    await useAppearanceStore.persist.rehydrate();

    expect(material().materialPreset).toBe("clear");
    expect(material().materialAlpha).toBe(0.9);
    expect(material().materialBlur).toBe(1.4);
    expect(material().materialEdge).toBe(1.1);
    expect(material().materialSaturation).toBe(1.2);
    expect(material().materialSheen).toBe(1.04);
    expect(readStore().ambientIntensity).toBe(0.4);
  });

  test("rehydrates a v3 balanced blob as frosted", async () => {
    localStorage.setItem(
      APPEARANCE_STORAGE_KEY,
      JSON.stringify({
        version: 3,
        state: { glass: "balanced", ambient: "subtle", sunAzimuth: 12 },
      }),
    );

    await useAppearanceStore.persist.rehydrate();

    expect(material().materialPreset).toBe("frosted");
    expect(material().materialBlur).toBe(presetTable().frosted.materialBlur);
    expect(readStore().ambientIntensity).toBe(0.55);
    expect(readStore().sunAzimuth).toBe(12);
  });

  test("rehydrates a stored frosted blob as frosted", async () => {
    localStorage.setItem(
      APPEARANCE_STORAGE_KEY,
      JSON.stringify({
        version: APPEARANCE_STORAGE_VERSION,
        state: { materialPreset: "frosted", materialBlur: 24, materialSpecular: 1 },
      }),
    );

    await useAppearanceStore.persist.rehydrate();

    expect(material().materialPreset).toBe("frosted");
    for (const key of materialKeys()) {
      expect(material()[key as keyof MaterialStore]).toBe(presetTable().frosted[key]);
    }
  });

  test("an explicitly chosen wallpaper survives a version bump", async () => {
    localStorage.setItem(
      APPEARANCE_STORAGE_KEY,
      JSON.stringify({
        version: APPEARANCE_STORAGE_VERSION - 1,
        state: { wallpaper: { preset: "none" }, density: "compact" },
      }),
    );

    await useAppearanceStore.persist.rehydrate();

    expect(readStore().wallpaper).toEqual({ preset: "none" });
    expect(readStore().density).toBe("compact");
    expect(material().materialPreset).toBe("liquid");
  });

  test("a theme flip repaints the mode wallpaper from the theme owner", () => {
    useAppStore.getState().setTheme("light");
    expect(document.documentElement.style.getPropertyValue("--wallpaper-image")).toBe(
      'url("/wallpapers/light-sage-field.webp")',
    );

    useAppStore.getState().setTheme("dark");
    expect(document.documentElement.style.getPropertyValue("--wallpaper-image")).toBe(
      'url("/wallpapers/dark-sage-field.webp")',
    );
  });

  test("the root class alone no longer drives the wallpaper", () => {
    useAppStore.setState({ theme: "light", systemTheme: "light" });
    const root = document.documentElement;
    root.classList.add("dark");

    try {
      expect(root.style.getPropertyValue("--wallpaper-image")).toBe(
        'url("/wallpapers/light-sage-field.webp")',
      );
    } finally {
      root.classList.remove("dark");
    }
  });
});
