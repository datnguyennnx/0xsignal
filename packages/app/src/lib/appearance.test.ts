/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import * as appearanceModule from "./appearance";

import {
  APPEARANCE_STORAGE_VERSION,
  DEFAULT_APPEARANCE,
  DEFAULT_MATERIAL,
  MATERIAL_SPEC,
  appearanceCssVars,
  applyAppearance,
  materialCssVars,
  migrateAppearance,
  sanitizeAppearance,
  sanitizeMaterial,
  sanitizeWallpaper,
  selectPersistedAppearance,
  type AppearancePrefs,
} from "./appearance";

const prefsWith = (patch: Partial<AppearancePrefs>): AppearancePrefs =>
  sanitizeAppearance({ ...DEFAULT_APPEARANCE, ...patch });

const schema = appearanceModule as unknown as Record<string, unknown>;
const PRESET_NAMES = ["clear", "frosted", "liquid", "satin", "smoked"] as const;

const presetTable = (): Record<string, Record<string, number>> => {
  const value = schema.MATERIAL_PRESETS;
  if (typeof value !== "object" || value === null) throw new Error("MATERIAL_PRESETS missing");
  return value as Record<string, Record<string, number>>;
};

const materialKeys = (): string[] => {
  const value = schema.MATERIAL_KEYS;
  if (!Array.isArray(value)) throw new Error("MATERIAL_KEYS missing");
  return value as string[];
};

const materialDefault = (key: string): number => {
  const value = (DEFAULT_MATERIAL as unknown as Record<string, unknown>)[key];
  if (typeof value !== "number") throw new Error(`DEFAULT_MATERIAL.${key} missing`);
  return value;
};

const materialSpec = (key: string): { min: number; max: number } => {
  const value = (MATERIAL_SPEC as unknown as Record<string, unknown>)[key];
  if (typeof value !== "object" || value === null) throw new Error(`MATERIAL_SPEC.${key} missing`);
  return value as { min: number; max: number };
};

const readPrefs = (value: unknown): Record<string, unknown> =>
  sanitizeAppearance(value) as unknown as Record<string, unknown>;

const readResolved = (value: unknown): Record<string, unknown> =>
  migrateAppearance(value) as unknown as Record<string, unknown>;

const readPersisted = (value: AppearancePrefs): Record<string, unknown> =>
  selectPersistedAppearance(value) as unknown as Record<string, unknown>;

const readMaterial = (value: unknown): Record<string, number> =>
  sanitizeMaterial(value as never) as unknown as Record<string, number>;

describe("appearance shape", () => {
  test("v4 persists the material preset beside the light dial", () => {
    expect(APPEARANCE_STORAGE_VERSION).toBe(4);
    expect(Object.keys(DEFAULT_APPEARANCE).sort()).toEqual([
      "ambientIntensity",
      "density",
      "lightMotion",
      "marketColors",
      "materialPreset",
      "noise",
      "parallax",
      "radius",
      "sunAzimuth",
      "sunElevation",
      "uiScale",
      "wallpaper",
    ]);
  });

  test("drops the v3 glass keys on read", () => {
    const prefs = sanitizeAppearance({
      glass: "frosted",
      ambient: "vivid",
      glassAlpha: 1.4,
      density: "compact",
    });

    expect(prefs.density).toBe("compact");
    expect("ambient" in prefs).toBe(false);
    expect("glass" in prefs).toBe(false);
    expect("glassAlpha" in prefs).toBe(false);
  });

  test("clamps the sun rig, parallax, ambient and noise", () => {
    const prefs = sanitizeAppearance({
      sunAzimuth: 999,
      sunElevation: -8,
      parallax: { control: 5, overlay: 0, pane: 0.4 },
      ambientIntensity: -1,
      noise: 9,
    });

    expect(prefs.sunAzimuth).toBe(359);
    expect(prefs.sunElevation).toBe(4);
    expect(prefs.parallax).toEqual({ control: 2, overlay: 0, well: 0.8, pane: 0.4, card: 0 });
    expect(prefs.ambientIntensity).toBe(0);
    expect(prefs.noise).toBe(1.5);
  });

  test("the defaults mirror the solar rig", () => {
    expect(DEFAULT_APPEARANCE.sunAzimuth).toBe(348);
    expect(DEFAULT_APPEARANCE.sunElevation).toBe(34);
    expect(DEFAULT_APPEARANCE.parallax).toEqual({
      control: 0.8,
      overlay: 0.6,
      well: 0.8,
      pane: 0,
      card: 0,
    });
    expect(DEFAULT_APPEARANCE.lightMotion).toBe("subtle");
  });
});

describe("material presets", () => {
  test("ships five presets covering every material key", () => {
    const presets = presetTable();
    expect(Object.keys(presets).sort()).toEqual([...PRESET_NAMES].sort());

    for (const name of PRESET_NAMES) {
      const preset = presets[name];
      expect(Object.keys(preset).sort()).toEqual([...materialKeys()].sort());
      for (const key of materialKeys()) {
        expect(Number.isFinite(preset[key])).toBe(true);
      }
    }

    const signatures = PRESET_NAMES.map((name) =>
      materialKeys()
        .map((key) => presets[name][key])
        .join("|"),
    );
    expect(new Set(signatures).size).toBe(PRESET_NAMES.length);
  });

  test("liquid is the default and a stored frosted still resolves", () => {
    expect(readPrefs(DEFAULT_APPEARANCE).materialPreset).toBe("liquid");
    expect(materialDefault("materialBlur")).toBe(18);
    expect(presetTable().liquid.materialBlur).toBe(18);

    for (const key of materialKeys()) {
      expect(materialDefault(key)).toBe(presetTable().liquid[key]);
    }

    const stored = readResolved({ materialPreset: "frosted" });
    expect(stored.materialPreset).toBe("frosted");
    for (const key of materialKeys()) {
      expect(stored[key]).toBe(presetTable().frosted[key]);
    }
  });

  test("accepts the five presets and custom, dropping unknown names", () => {
    for (const name of [...PRESET_NAMES, "custom"]) {
      expect(readPrefs({ materialPreset: name }).materialPreset).toBe(name);
    }
    expect(readPrefs({ materialPreset: "neon" }).materialPreset).toBe("liquid");
    expect(readPrefs({ materialPreset: 7 }).materialPreset).toBe("liquid");
  });

  test("clamps the material sliders to their specs with default fallbacks", () => {
    const clamped = readMaterial({
      materialSaturation: 9,
      materialTint: -1,
      materialSpecular: 9,
      materialRefraction: 9,
    });

    for (const key of ["materialSaturation", "materialSpecular", "materialRefraction"]) {
      expect(clamped[key]).toBe(materialSpec(key).max);
    }
    expect(clamped.materialTint).toBe(materialSpec("materialTint").min);
    expect(readMaterial({ materialTint: Number.NaN }).materialTint).toBe(
      materialDefault("materialTint"),
    );
  });

  test("writes only scalar material dials and leaves color to the theme", () => {
    const vars = materialCssVars(DEFAULT_MATERIAL);

    expect(vars["--glass-alpha"]).toBe(String(materialDefault("materialAlpha")));
    expect(vars["--glass-blur"]).toBe(`${materialDefault("materialBlur")}px`);
    expect(vars["--glass-saturate"]).toBe(String(materialDefault("materialSaturation")));
    expect(vars["--glass-tint-alpha"]).toBe(String(materialDefault("materialTint")));
    expect(vars["--glass-specular"]).toBe(String(materialDefault("materialSpecular")));
    expect(vars["--glass-refraction"]).toBe(String(materialDefault("materialRefraction")));
    expect(vars["--glass-edge"]).toBe(String(materialDefault("materialEdge")));
    expect(vars["--glass-sheen"]).toBe(String(materialDefault("materialSheen")));
    expect(vars["--glass-scrim"]).toBe(String(materialDefault("scrim")));
    expect("--material-tint-rgb" in vars).toBe(false);
    expect("--scrim" in vars).toBe(false);
    expect(Object.values(vars).some((value) => /(?:oklch|rgb|hsl|color-mix)\(/.test(value))).toBe(
      false,
    );
  });
});

describe("appearanceCssVars", () => {
  test("maps the light dial, ambient, noise and the transparent wallpaper layer", () => {
    const prefs = prefsWith({
      sunAzimuth: 200,
      sunElevation: 60,
      parallax: { ...DEFAULT_APPEARANCE.parallax, well: 0.4 },
      ambientIntensity: 1.25,
      noise: 0.4,
      wallpaper: { preset: "none" },
    });

    const light = appearanceCssVars(prefs, "light");
    const dark = appearanceCssVars(prefs, "dark");

    expect(Object.keys(light).sort()).toEqual(
      [
        "--light-ambient",
        "--light-azimuth",
        "--light-noise",
        "--light-parallax-k-card",
        "--light-parallax-k-control",
        "--light-parallax-k-overlay",
        "--light-parallax-k-pane",
        "--light-parallax-k-well",
        "--light-sun-elevation",
        "--wallpaper-image",
      ].sort(),
    );
    expect(
      Object.keys(light).every(
        (name) => name.startsWith("--light-") || name === "--wallpaper-image",
      ),
    ).toBe(true);
    expect(light["--light-azimuth"]).toBe("200deg");
    expect(light["--light-sun-elevation"]).toBe("60deg");
    expect(light["--light-parallax-k-well"]).toBe("0.4");
    expect(light["--light-parallax-k-control"]).toBe("0.8");
    expect(light["--light-ambient"]).toBe("1.25");
    expect(light["--light-noise"]).toBe("0.4");
    expect(light["--wallpaper-image"]).toBe("linear-gradient(transparent, transparent)");
    expect(dark["--wallpaper-image"]).toBe("linear-gradient(transparent, transparent)");
  });

  test("none is a valid image layer instead of an empty value", () => {
    const prefs = prefsWith({ wallpaper: { preset: "none" } });
    expect(appearanceCssVars(prefs)["--wallpaper-image"]).toBe(
      "linear-gradient(transparent, transparent)",
    );
  });
});

describe("wallpaper presets", () => {
  test("defaults to none and normalizes every stored wallpaper to none", () => {
    expect(DEFAULT_APPEARANCE.wallpaper).toEqual({ preset: "none" });
    expect(sanitizeWallpaper(undefined)).toEqual({ preset: "none" });
    expect(sanitizeWallpaper({ preset: "none" })).toEqual({ preset: "none" });
    expect(sanitizeWallpaper({ preset: "sage" })).toEqual({ preset: "none" });
    expect(sanitizeWallpaper({ preset: "custom", url: "/wallpapers/local.webp" })).toEqual({
      preset: "none",
    });
  });
});

describe("v4 migration", () => {
  test("maps a v3 clear glass choice and every glass knob", () => {
    const migrated = readResolved({
      glass: "clear",
      ambient: "subtle",
      glassAlpha: 0.9,
      glassBlur: 1.5,
      glassEdge: 1.2,
      glassSaturate: 1.1,
      glassBrightness: 1.05,
      ambientIntensity: 0.55,
      noise: 1,
    });

    expect(migrated.materialPreset).toBe("clear");
    expect(migrated.materialAlpha).toBe(0.9);
    expect(migrated.materialBlur).toBe(1.5);
    expect(migrated.materialEdge).toBe(1.2);
    expect(migrated.materialSaturation).toBe(1.1);
    expect(migrated.materialSheen).toBe(1.05);
    expect(migrated.materialTint).toBe(presetTable().clear.materialTint);
    expect(migrated.ambientIntensity).toBe(0.55);
  });

  test("keeps a v3 frosted choice and sends balanced to frosted", () => {
    const frosted = readResolved({ glass: "frosted" });
    const balanced = readResolved({ glass: "balanced" });

    expect(frosted.materialPreset).toBe("frosted");
    expect(frosted.materialBlur).toBe(presetTable().frosted.materialBlur);
    expect(balanced.materialPreset).toBe("frosted");
    for (const key of materialKeys()) {
      expect(balanced[key]).toBe(presetTable().frosted[key]);
    }
  });

  test("maps the v3 ambient preset onto the lighting knob", () => {
    expect(readResolved({ ambient: "off" }).ambientIntensity).toBe(0);
    expect(readResolved({ ambient: "subtle" }).ambientIntensity).toBe(0.55);
    expect(readResolved({ ambient: "vivid" }).ambientIntensity).toBe(1.25);
    expect(readResolved({ ambient: "vivid", ambientIntensity: 0.2 }).ambientIntensity).toBe(0.2);
  });

  test("reads a v2 blob, which ships no glass knobs", () => {
    const migrated = readResolved({
      glass: "clear",
      ambient: "vivid",
      density: "compact",
      uiScale: "large",
      radius: "round",
      marketColors: "swapped",
    });

    expect(migrated.materialPreset).toBe("clear");
    for (const key of materialKeys()) {
      expect(migrated[key]).toBe(presetTable().clear[key]);
    }
    expect(migrated.ambientIntensity).toBe(1.25);
    expect(migrated.density).toBe("compact");
    expect(migrated.uiScale).toBe("large");
    expect(migrated.radius).toBe("round");
    expect(migrated.marketColors).toBe("swapped");
    expect(migrated.noise).toBe(DEFAULT_APPEARANCE.noise);
  });

  test("clamps the v3 glass knobs to the material scale", () => {
    const migrated = readResolved({
      glass: "frosted",
      glassAlpha: 9,
      glassBlur: -4,
      glassSaturate: 9,
    });

    expect(migrated.materialAlpha).toBe(materialSpec("materialAlpha").max);
    expect(migrated.materialBlur).toBe(materialSpec("materialBlur").min);
    expect(migrated.materialSaturation).toBe(materialSpec("materialSaturation").max);
  });

  test("keeps the current v4 preset and explicit material keys", () => {
    const migrated = readResolved({ materialPreset: "satin", materialBlur: 18 });

    expect(migrated.materialPreset).toBe("satin");
    expect(migrated.materialBlur).toBe(18);
    expect(migrated.materialTint).toBe(presetTable().satin.materialTint);
  });

  test("falls back safely on a corrupt blob and a missing key", () => {
    const corrupt = readResolved({
      glass: "neon",
      ambient: 7,
      glassAlpha: "wide",
      glassBlur: Number.NaN,
      materialPreset: 7,
      wallpaper: { preset: "custom", url: "/w.webp" },
    });

    expect(corrupt.materialPreset).toBe("liquid");
    expect(corrupt.materialAlpha).toBe(DEFAULT_MATERIAL.materialAlpha);
    expect(corrupt.materialBlur).toBe(DEFAULT_MATERIAL.materialBlur);
    expect(corrupt.ambientIntensity).toBe(DEFAULT_APPEARANCE.ambientIntensity);
    expect(corrupt.wallpaper).toEqual({ preset: "none" });

    const missing = readResolved(undefined);
    expect(missing.materialPreset).toBe("liquid");
    for (const key of materialKeys()) {
      expect(missing[key]).toBe(materialDefault(key));
    }
    expect(missing.wallpaper).toEqual({ preset: "none" });
    expect(missing.density).toBe(DEFAULT_APPEARANCE.density);
  });
});

describe("applyAppearance", () => {
  const fakeRoot = () => {
    const vars: Record<string, string> = {};
    return {
      vars,
      element: {
        dataset: {} as Record<string, string>,
        style: {
          setProperty: (name: string, value: string) => {
            vars[name] = value;
          },
        },
      },
    };
  };

  test("writes the requested mode variables and datasets", () => {
    const { vars, element } = fakeRoot();
    const previousDocument = Reflect.get(globalThis, "document");
    Reflect.set(globalThis, "document", { documentElement: element });

    try {
      applyAppearance(DEFAULT_APPEARANCE, "dark");
    } finally {
      Reflect.set(globalThis, "document", previousDocument);
    }

    expect(vars).toEqual(appearanceCssVars(DEFAULT_APPEARANCE, "dark"));
    expect(element.dataset.density).toBe(DEFAULT_APPEARANCE.density);
    expect(element.dataset.radius).toBe(DEFAULT_APPEARANCE.radius);
    expect(element.dataset.marketColors).toBe(DEFAULT_APPEARANCE.marketColors);
    expect(element.dataset.lightMotion).toBe(DEFAULT_APPEARANCE.lightMotion);
    expect(element.dataset.uiScale).toBeUndefined();
    expect(element.dataset.ambient).toBeUndefined();
  });
});

describe("selectPersistedAppearance", () => {
  test("persists the v4 preset and every material key", () => {
    const persisted = readPersisted({ ...DEFAULT_APPEARANCE, ...DEFAULT_MATERIAL });

    expect(Object.keys(persisted).sort()).toEqual(
      [...Object.keys(DEFAULT_APPEARANCE), ...materialKeys()].sort(),
    );
    expect(persisted.materialPreset).toBe("liquid");
    expect(persisted.materialBlur).toBe(18);
    for (const key of materialKeys()) {
      expect(persisted[key]).toBe(materialDefault(key));
    }
    expect(persisted.parallax).toEqual(DEFAULT_APPEARANCE.parallax);
    expect(persisted.wallpaper).not.toBe(DEFAULT_APPEARANCE.wallpaper);
  });
});
