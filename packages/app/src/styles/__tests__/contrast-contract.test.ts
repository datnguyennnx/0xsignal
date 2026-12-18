/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import * as appearanceModule from "../../lib/appearance";
import { clamp } from "@/core/utils/clamp";

import {
  abOf,
  composite as compositeOver,
  deltaAb,
  encoded as encodedStyle,
  fromEncoded,
  lookups as styleLookups,
  parseColor as parseStyleColor,
  tokenColor,
} from "./oklab-ab";

type Mode = "light" | "dark";
type Color = { l: number; c: number; h: number; alpha: number };
type Rgb = [number, number, number];

const read = (name: string): string => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

const primitiveSource = read("tokens.primitive.css");
const semanticSource = read("tokens.semantic.css");
const dataSource = read("tokens.data.css");
const materialSource = read("tokens.material.css");
const preferencesSource = read("preferences.css");

function declarations(block: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const match of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    const name = match[1];
    const value = match[2];
    if (name !== undefined && value !== undefined) {
      map.set(name, value.replaceAll(/\s+/g, " ").trim());
    }
  }
  return map;
}

const SEMANTIC_LIGHT_AT = semanticSource.indexOf(":root,\n.light {");
const SEMANTIC_DARK_AT = semanticSource.indexOf(':is([data-theme="dark"], .dark)');
const DATA_LIGHT_AT = dataSource.indexOf(":root,\n.light {");
const DATA_DARK_AT = dataSource.indexOf(':is([data-theme="dark"], .dark)');
const MATERIAL_LIGHT_AT = materialSource.indexOf(":root,\n  .light {");
const MATERIAL_DARK_AT = materialSource.indexOf(':is([data-theme="dark"], .dark)');
const PREFERENCES_DEFAULT_AT = preferencesSource.indexOf('html[data-market-colors="swapped"]');

if (
  [
    SEMANTIC_LIGHT_AT,
    SEMANTIC_DARK_AT,
    DATA_LIGHT_AT,
    DATA_DARK_AT,
    MATERIAL_LIGHT_AT,
    MATERIAL_DARK_AT,
    PREFERENCES_DEFAULT_AT,
  ].includes(-1)
) {
  throw new Error("contract markers moved");
}

const primitive = declarations(primitiveSource);
const semanticShared = declarations(semanticSource.slice(0, SEMANTIC_LIGHT_AT));
const lightSemantic = declarations(semanticSource.slice(SEMANTIC_LIGHT_AT, SEMANTIC_DARK_AT));
const darkSemantic = declarations(semanticSource.slice(SEMANTIC_DARK_AT));
const lightData = declarations(dataSource.slice(DATA_LIGHT_AT, DATA_DARK_AT));
const darkData = declarations(dataSource.slice(DATA_DARK_AT));
const materialShared = declarations(materialSource.slice(0, MATERIAL_LIGHT_AT));
const lightMaterial = declarations(materialSource.slice(MATERIAL_LIGHT_AT, MATERIAL_DARK_AT));
const darkMaterial = declarations(materialSource.slice(MATERIAL_DARK_AT));
const preferenceDefaults = declarations(preferencesSource.slice(0, PREFERENCES_DEFAULT_AT));
const HELPER = styleLookups();
const CSS_ALPHA = Number(materialShared.get("--material-alpha"));

type Lookup = (name: string) => string | undefined;

function lookup(...maps: Map<string, string>[]): Lookup {
  return (name) => {
    for (const map of maps) {
      const value = map.get(name);
      if (value !== undefined) return value;
    }
    return undefined;
  };
}

const byMode: Record<Mode, Lookup> = {
  light: lookup(
    lightData,
    lightSemantic,
    lightMaterial,
    materialShared,
    semanticShared,
    preferenceDefaults,
    primitive,
  ),
  dark: lookup(
    darkData,
    darkSemantic,
    darkMaterial,
    materialShared,
    semanticShared,
    preferenceDefaults,
    primitive,
  ),
};

function parseColor(raw: string, find: Lookup, seen = new Set<string>()): Color {
  const value = raw.replaceAll(/\s+/g, " ").trim();
  const variable = /^var\((--[a-z0-9-]+)(?:,\s*([^)]+))?\)$/i.exec(value);
  if (variable !== null) {
    const name = variable[1];
    if (name === undefined) throw new Error(`bad variable: ${value}`);
    if (seen.has(name)) throw new Error(`cycle: ${name}`);
    seen.add(name);
    const next = find(name);
    if (next === undefined) throw new Error(`unresolved token: ${name}`);
    return parseColor(next, find, seen);
  }
  if (value === "transparent") return { l: 0, c: 0, h: 0, alpha: 0 };
  if (value === "black") return { l: 0, c: 0, h: 0, alpha: 1 };
  if (value === "white") return { l: 1, c: 0, h: 0, alpha: 1 };

  const oklch = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([^)]+))?\)$/.exec(value);
  if (oklch !== null) {
    const [, l = "0", c = "0", h = "0", alpha] = oklch;
    return {
      l: Number(l),
      c: Number(c),
      h: Number(h),
      alpha: alpha === undefined ? 1 : Number(alpha),
    };
  }

  const mix = /^color-mix\(in (?:srgb|oklab|oklch),\s*(.+?)\s+([\d.]+%),\s*transparent\)$/.exec(
    value,
  );
  if (mix !== null) {
    const [, color = "", percent = "0%"] = mix;
    const inner = parseColor(color, find, seen);
    return { ...inner, alpha: inner.alpha * (Number(percent.slice(0, -1)) / 100) };
  }

  const pair =
    /^color-mix\(in (srgb|oklab|oklch),\s*(.+?)\s+([\d.]+%),\s*(.+?)(?:\s+([\d.]+%))?\)$/.exec(
      value,
    );
  if (pair !== null) {
    const [, space = "srgb", first = "", firstPct = "0%", second = "", secondPct] = pair;
    const firstWeight = Number(firstPct.slice(0, -1));
    const secondWeight =
      secondPct === undefined ? 100 - firstWeight : Number(secondPct.slice(0, -1));
    const total = firstWeight + secondWeight;
    const weight = total === 0 ? 0 : firstWeight / total;
    const a = parseColor(first, find, new Set(seen));
    const b = parseColor(second, find, new Set(seen));
    const blended = (x: number, y: number): number => x * weight + y * (1 - weight);
    if (space === "oklab") {
      const components = (color: Color): [number, number, number] => {
        const radians = (color.h * Math.PI) / 180;
        return [color.l, color.c * Math.cos(radians), color.c * Math.sin(radians)];
      };
      const [l1, a1, b1] = components(a);
      const [l2, a2, b2] = components(b);
      const aAxis = blended(a1, a2);
      const bAxis = blended(b1, b2);
      const hue = (Math.atan2(bAxis, aAxis) * 180) / Math.PI;
      return {
        l: blended(l1, l2),
        c: Math.hypot(aAxis, bAxis),
        h: hue < 0 ? hue + 360 : hue,
        alpha: blended(a.alpha, b.alpha),
      };
    }
    return {
      l: blended(a.l, b.l),
      c: blended(a.c, b.c),
      h: blended(a.h, b.h),
      alpha: blended(a.alpha, b.alpha),
    };
  }

  throw new Error(`unsupported color: ${value}`);
}

function resolve(name: string, mode: Mode): Color {
  const raw = byMode[mode](name);
  if (raw === undefined) throw new Error(`missing token: ${name}`);
  return parseColor(raw, byMode[mode]);
}

function toLinear(color: Color): Rgb {
  const h = (color.h * Math.PI) / 180;
  const a = color.c * Math.cos(h);
  const b = color.c * Math.sin(h);
  const l = (color.l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (color.l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (color.l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, 0, 1),
    clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, 0, 1),
    clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s, 0, 1),
  ];
}

const encode = (value: number): number =>
  value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
const decode = (value: number): number =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

function composite(color: Color, background: Rgb): Rgb {
  const foreground = toLinear(color).map(encode);
  const backdrop = background.map(encode);
  return [0, 1, 2].map((index) => {
    const mixed =
      color.alpha * (foreground[index] ?? 0) + (1 - color.alpha) * (backdrop[index] ?? 0);
    return decode(mixed) as number;
  }) as Rgb;
}

function luminance([r, g, b]: Rgb): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

function fillColor(mode: Mode, thickness: "thin" | "regular" | "thick"): Color {
  return tokenColor(HELPER[mode], `--material-${thickness}-fill`);
}

function bodyShade(mode: Mode): Color {
  return tokenColor(HELPER[mode], "--material-rim-body");
}

function band(mode: Mode): { label: string; rgb: Rgb }[] {
  const rungs = [
    "--surface-inset",
    "--surface-canvas",
    "--surface-base",
    "--surface-elevated",
  ] as const;
  const entries = rungs.map((rung) => ({
    label: rung.replace("--surface-", ""),
    rgb: toLinear(resolve(rung, mode)),
  }));
  for (const thickness of ["thin", "regular", "thick"] as const) {
    const fill = fillColor(mode, thickness);
    for (const rung of rungs) {
      entries.push({
        label: `${thickness} on ${rung.replace("--surface-", "")}`,
        rgb: composite(fill, toLinear(resolve(rung, mode))),
      });
    }
  }
  return entries;
}

function appliedBand(mode: Mode, preset: Record<string, number>): { label: string; rgb: Rgb }[] {
  const canvas = toLinear(resolve("--surface-canvas", mode));
  const base = toLinear(resolve("--surface-base", mode));
  const tint = toLinear(resolve("--surface-base", mode));
  const entries = [
    { label: "canvas", rgb: canvas },
    { label: "base", rgb: base },
  ];
  for (const thickness of ["thin", "regular", "thick"] as const) {
    const fill = fillColor(mode, thickness);
    const applied = { ...fill, alpha: (fill.alpha / CSS_ALPHA) * (preset.materialAlpha ?? 0) };
    entries.push({ label: `${thickness} on canvas`, rgb: composite(applied, canvas) });
    entries.push({ label: `${thickness} on base`, rgb: composite(applied, base) });
  }
  return entries.map((entry) => ({
    label: entry.label,
    rgb: overRgb(tint, preset.materialTint ?? 0, entry.rgb),
  }));
}

// The orderbook card is a regular material at the applied default preset: 64% fill at the
// default alpha plus the default tint, over the canvas field it sits on, and an in-range row
// adds its own overlay above the wash.
const BOOK_PANE_ALPHA =
  1 - (1 - 0.64 * materialDefault("materialAlpha")) * (1 - materialDefault("materialTint"));

function bookSurface(mode: Mode, fill: Color): Rgb {
  const page = toLinear(resolve("--surface-canvas", mode));
  const pane = composite({ ...resolve("--surface-base", mode), alpha: BOOK_PANE_ALPHA }, page);
  const wash = composite(fill, pane);
  return composite(
    { ...resolve("--text-primary", mode), alpha: mode === "light" ? 0.05 : 0.1 },
    wash,
  );
}

function materialDefault(key: string): number {
  const value = (appearanceModule.DEFAULT_MATERIAL as unknown as Record<string, unknown>)[key];
  if (typeof value !== "number") throw new Error(`DEFAULT_MATERIAL.${key} missing`);
  return value;
}

function presetTable(): Record<string, Record<string, number>> {
  const value = (appearanceModule as unknown as Record<string, unknown>).MATERIAL_PRESETS;
  if (typeof value !== "object" || value === null) throw new Error("MATERIAL_PRESETS missing");
  return value as Record<string, Record<string, number>>;
}

function tintRgb(mode: Mode): Rgb {
  return toLinear(resolve("--surface-base", mode));
}

function overRgb(foreground: Rgb, alpha: number, background: Rgb): Rgb {
  const backdrop = background.map(encode);
  return [0, 1, 2].map((index) =>
    decode(alpha * (foreground[index] ?? 0) + (1 - alpha) * (backdrop[index] ?? 0)),
  ) as Rgb;
}

describe("AA contrast by construction", () => {
  test("light ink and muted clear AA across the material band", () => {
    const ink = toLinear(resolve("--text-primary", "light"));
    const muted = toLinear(resolve("--text-secondary", "light"));
    const shade = bodyShade("light");
    for (const entry of band("light")) {
      expect(contrast(ink, entry.rgb)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(muted, entry.rgb)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(muted, composite(shade, entry.rgb))).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("dark ink and muted clear AA across the material band", () => {
    const ink = toLinear(resolve("--text-primary", "dark"));
    const muted = toLinear(resolve("--text-secondary", "dark"));
    const shade = bodyShade("dark");
    for (const entry of band("dark")) {
      expect(contrast(ink, entry.rgb)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(muted, entry.rgb)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(muted, composite(shade, entry.rgb))).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("keeps both ends of the material composite readable", () => {
    for (const mode of ["light", "dark"] as const) {
      const entries = band(mode);
      const ends = [entries[0], entries.at(-1)];
      const muted = toLinear(resolve("--text-secondary", mode));
      for (const entry of ends) {
        if (entry !== undefined) {
          expect(contrast(muted, entry.rgb)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  test("focus, checked and icons clear 3:1", () => {
    for (const mode of ["light", "dark"] as const) {
      const surfaces = [
        toLinear(resolve("--surface-canvas", mode)),
        toLinear(resolve("--surface-base", mode)),
      ];
      const focus = toLinear(resolve("--focus-color", mode));
      expect(resolve("--focus-color", mode).alpha).toBe(1);
      const checked = toLinear(resolve("--info", mode));
      const icon = toLinear(resolve("--ink", mode));
      expect(resolve("--control-border", mode).alpha).toBe(0);
      for (const surface of surfaces) {
        expect(contrast(focus, surface)).toBeGreaterThanOrEqual(3);
        expect(contrast(checked, surface)).toBeGreaterThanOrEqual(3);
        expect(contrast(icon, surface)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  test("selected fill keeps ink at AA", () => {
    for (const mode of ["light", "dark"] as const) {
      const ink = toLinear(resolve("--text-primary", mode));
      const label = toLinear(resolve("--selected-ink", mode));
      const fill = resolve("--selected-fill", mode);
      expect(fill.c).toBeLessThanOrEqual(0.02);
      expect(fill.alpha).toBeCloseTo(0.11, 5);
      for (const surface of ["--surface-canvas", "--surface-base"] as const) {
        const selected = composite(fill, toLinear(resolve(surface, mode)));
        expect(contrast(ink, selected)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(label, selected)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test("danger text and border clear AA", () => {
    for (const mode of ["light", "dark"] as const) {
      const canvas = toLinear(resolve("--surface-canvas", mode));
      const danger = toLinear(resolve("--destructive", mode));
      const dangerBg = resolve("--danger-bg", mode);
      const dangerBorder = composite(resolve("--danger-border", mode), canvas);
      expect(contrast(danger, canvas)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(danger, composite(dangerBg, canvas))).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(danger, composite(dangerBg, toLinear(resolve("--surface-base", mode)))),
      ).toBeGreaterThanOrEqual(4.5);
      expect(contrast(dangerBorder, canvas)).toBeGreaterThanOrEqual(3);
    }
  });

  test("primary keeps a moss, readable pair", () => {
    for (const mode of ["light", "dark"] as const) {
      const primary = resolve("--primary", mode);
      expect(primary.c).toBeGreaterThan(0.05);
      expect(primary.c).toBeLessThanOrEqual(0.075);
      expect(primary.h).toBeCloseTo(142.4, 0);
      expect(
        contrast(toLinear(resolve("--primary-foreground", mode)), toLinear(primary)),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("material fills climb with thickness in both modes", () => {
    for (const mode of ["light", "dark"] as const) {
      const canvas = toLinear(resolve("--surface-canvas", mode));
      const thin = luminance(composite(fillColor(mode, "thin"), canvas));
      const regular = luminance(composite(fillColor(mode, "regular"), canvas));
      const thick = luminance(composite(fillColor(mode, "thick"), canvas));
      expect(thin).toBeLessThan(regular);
      expect(regular).toBeLessThan(thick);
    }
  });

  test("every preset keeps ink AA over its strongest tint", () => {
    for (const preset of Object.values(presetTable())) {
      for (const mode of ["light", "dark"] as const) {
        const tint = tintRgb(mode);
        const ink = toLinear(resolve("--text-primary", mode));
        const muted = toLinear(resolve("--text-secondary", mode));
        for (const entry of band(mode)) {
          const tinted = overRgb(tint, preset.materialTint, entry.rgb);
          expect(contrast(ink, tinted)).toBeGreaterThanOrEqual(4.5);
          expect(contrast(muted, tinted)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  test("the applied liquid default clears AA on every surface", () => {
    for (const mode of ["light", "dark"] as const) {
      const ink = toLinear(resolve("--text-primary", mode));
      const muted = toLinear(resolve("--text-secondary", mode));
      for (const entry of appliedBand(mode, presetTable().liquid)) {
        expect(contrast(ink, entry.rgb)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(muted, entry.rgb)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test("keeps the dark cap brighter than the layer it sits on", () => {
    const raw = darkMaterial.get("--material-rim-specular") ?? "";
    const alpha = Number(/calc\(([\d.]+) \* var\(--material-edge\)\)/.exec(raw)?.[1] ?? 0);
    expect(alpha).toBeGreaterThanOrEqual(0.9);

    for (const thickness of ["thin", "regular", "thick"] as const) {
      const fill = composite(
        fillColor("dark", thickness),
        toLinear(resolve("--surface-canvas", "dark")),
      );
      for (const [key, floor] of [
        [0.75, 3],
        [0.375, 2.5],
      ] as const) {
        const cap = composite({ l: 1, c: 0, h: 0, alpha: alpha * key }, fill);
        expect(contrast(cap, fill)).toBeGreaterThanOrEqual(floor);
      }
    }
  });

  test("keeps every market pair at AA on the material band and the well", () => {
    for (const mode of ["light", "dark"] as const) {
      const well = composite(
        resolve("--well-fill", mode),
        toLinear(resolve("--surface-base", mode)),
      );
      const surfaces = [...band(mode).map((entry) => entry.rgb), well];
      for (const token of [
        "--market-up",
        "--market-down",
        "--market-cb-up",
        "--market-cb-down",
      ] as const) {
        const ink = toLinear(resolve(token, mode));
        const foreground = toLinear(resolve(`${token}-foreground`, mode));
        for (const surface of surfaces) {
          expect(contrast(ink, surface)).toBeGreaterThanOrEqual(4.5);
        }
        expect(contrast(foreground, ink)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test("keeps disabled ink at AA on its neutral fill", () => {
    for (const mode of ["light", "dark"] as const) {
      expect(
        contrast(toLinear(resolve("--muted-foreground", mode)), toLinear(resolve("--muted", mode))),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("keeps orderbook depth on the trade wash at AA", () => {
    for (const mode of ["light", "dark"] as const) {
      const alpha = Number((byMode[mode]("--depth-fill-opacity") ?? "").replace("%", "")) / 100;
      expect(alpha).toBeGreaterThan(0);
      expect(alpha).toBeLessThanOrEqual(0.17);
      for (const [fillToken, inkToken] of [
        ["--trade-up", "--book-up-ink"],
        ["--trade-down", "--book-down-ink"],
      ] as const) {
        const fill = { ...resolve(fillToken, mode), alpha };
        const ink = toLinear(resolve(inkToken, mode));
        const primary = toLinear(resolve("--text-primary", mode));
        for (const entry of band(mode)) {
          const surface = composite(fill, entry.rgb);
          expect(contrast(ink, surface)).toBeGreaterThanOrEqual(4.5);
          expect(contrast(primary, surface)).toBeGreaterThanOrEqual(4.5);
        }
        const surface = bookSurface(mode, fill);
        expect(contrast(ink, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(primary, surface)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test("keeps row hover neutral and info readable", () => {
    for (const mode of ["light", "dark"] as const) {
      expect(resolve("--state-hover-fill", mode).c).toBeLessThanOrEqual(0.02);
      const info = toLinear(resolve("--info", mode));
      for (const token of ["--surface-canvas", "--surface-base"] as const) {
        expect(contrast(info, toLinear(resolve(token, mode)))).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test("keeps the darkest rung inside the AA band", () => {
    const rungs = [
      "--surface-inset",
      "--surface-canvas",
      "--surface-base",
      "--surface-elevated",
    ] as const;
    for (const mode of ["light", "dark"] as const) {
      const levels = rungs.map((rung) => resolve(rung, mode).l);
      expect(levels[0]).toBe(Math.min(...levels));
      for (const rung of rungs) {
        const surface = toLinear(resolve(rung, mode));
        for (const ink of [
          "--text-primary",
          "--text-secondary",
          "--accent-ink",
          "--warn",
        ] as const) {
          const measured = contrast(toLinear(resolve(ink, mode)), surface);
          expect({ mode, rung, ink, ratio: Math.round(measured * 100) / 100 }).toEqual({
            mode,
            rung,
            ink,
            ratio: expect.any(Number),
          });
          expect(measured).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  test("derives the mobile pane from the mode surface instead of a literal triplet", () => {
    for (const mode of ["light", "dark"] as const) {
      const paper = tokenColor(HELPER[mode], "--surface-canvas");
      const raw =
        HELPER[mode]("--glass-ref-chrome-fill") ?? HELPER[mode]("--glass-chrome-fill") ?? "";
      expect({ mode, pane: raw === "" }).toEqual({ mode, pane: false });
      const pane = fromEncoded(
        compositeOver(parseStyleColor(raw, HELPER[mode]), encodedStyle(paper)),
      );
      const distance = deltaAb(abOf(pane), abOf(paper));
      expect({
        mode,
        pane: distance <= 0.004 ? 0 : Math.round(distance * 10000) / 10000,
      }).toEqual({ mode, pane: 0 });
      expect(
        contrast(toLinear(tokenColor(HELPER[mode], "--muted-foreground")), toLinear(pane)),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
