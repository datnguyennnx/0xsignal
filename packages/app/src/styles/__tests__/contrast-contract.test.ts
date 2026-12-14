/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import * as appearanceModule from "../../lib/appearance";
import { clamp } from "@/core/utils/clamp";

type Mode = "light" | "dark";
type Color = { l: number; c: number; h: number; alpha: number };
type Rgb = [number, number, number];

const read = (name: string): string => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

const primitiveSource = read("tokens.primitive.css");
const semanticSource = read("tokens.semantic.css");
const materialSource = read("tokens.material.css");
const materialSheetSource = read("material.css");
const utilitiesSource = read("utilities.css");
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
const MATERIAL_LIGHT_AT = materialSource.indexOf(":root,\n  .light {");
const MATERIAL_DARK_AT = materialSource.indexOf(':is([data-theme="dark"], .dark)');
const PREFERENCES_DEFAULT_AT = preferencesSource.indexOf('html[data-market-colors="swapped"]');

if (
  [
    SEMANTIC_LIGHT_AT,
    SEMANTIC_DARK_AT,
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
const materialShared = declarations(materialSource.slice(0, MATERIAL_LIGHT_AT));
const lightMaterial = declarations(materialSource.slice(MATERIAL_LIGHT_AT, MATERIAL_DARK_AT));
const darkMaterial = declarations(materialSource.slice(MATERIAL_DARK_AT));
const preferenceDefaults = declarations(preferencesSource.slice(0, PREFERENCES_DEFAULT_AT));

const MOBILE_REF_AT = materialSource.indexOf('\n  [data-shell="mobile"] {');
const MOBILE_REF_DARK_AT = materialSource.indexOf(
  '\n  :is([data-theme="dark"], .dark) [data-shell="mobile"] {',
);

if (MOBILE_REF_AT === -1 || MOBILE_REF_DARK_AT <= MOBILE_REF_AT) {
  throw new Error("mobile glass markers moved");
}

const mobileRefLight = declarations(materialSource.slice(MOBILE_REF_AT, MOBILE_REF_DARK_AT));
const mobileRefDark = declarations(materialSource.slice(MOBILE_REF_DARK_AT));
const MATERIAL_ALPHA = Number(materialShared.get("--material-alpha"));

type RefRole = "pill" | "chrome" | "overlay";

interface RefRecipe {
  readonly base: readonly [number, number, number];
  readonly highlight: number;
  readonly fillAlpha: (role: RefRole) => number;
}

function refRecipe(map: Map<string, string>): RefRecipe {
  const channels = (map.get("--glass-ref-base") ?? "").split(/\s+/).map(Number);
  if (channels.length !== 3 || channels.some(Number.isNaN)) {
    throw new Error("bad ref base");
  }
  const multiplier = Number(
    /calc\(var\(--material-alpha\) \* ([\d.]+)\)/.exec(map.get("--glass-ref-alpha") ?? "")?.[1],
  );
  if (Number.isNaN(multiplier)) throw new Error("bad ref alpha");
  const highlight = Number(
    /rgb\(255 255 255 \/ ([\d.]+)\)/.exec(map.get("--glass-ref-highlight") ?? "")?.[1],
  );
  return {
    base: [channels[0] as number, channels[1] as number, channels[2] as number],
    highlight,
    fillAlpha: (role) => {
      const offset = /calc\(var\(--glass-ref-alpha\) ([+-]) ([\d.]+)\)/.exec(
        map.get(`--glass-ref-${role}-fill`) ?? "",
      );
      const delta = offset === null ? 0 : Number(offset[2]) * (offset[1] === "-" ? -1 : 1);
      return Math.min(1, MATERIAL_ALPHA * multiplier + delta);
    },
  };
}

function overSurface(fill: readonly [number, number, number], alpha: number, backdrop: Rgb): Rgb {
  const under = backdrop.map(encode);
  return [0, 1, 2].map((index) =>
    decode(alpha * ((fill[index] ?? 0) / 255) + (1 - alpha) * (under[index] ?? 0)),
  ) as Rgb;
}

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
    lightSemantic,
    lightMaterial,
    materialShared,
    semanticShared,
    preferenceDefaults,
    primitive,
  ),
  dark: lookup(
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
  const map = mode === "light" ? lightMaterial : darkMaterial;
  const raw = map.get(`--material-${thickness}-fill`);
  const percent =
    raw === undefined ? null : /calc\(([\d.]+)% \* var\(--material-alpha\)\)/.exec(raw);
  if (percent?.[1] === undefined) throw new Error(`missing fill alpha: ${mode}/${thickness}`);
  return { ...resolve("--surface-base", mode), alpha: Number(percent[1]) / 100 };
}

function bodyShade(mode: Mode): Color {
  const map = mode === "light" ? lightMaterial : darkMaterial;
  const raw = map.get("--material-rim-body") ?? "";
  const match = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+) \/ calc\(([\d.]+) /.exec(raw);
  if (match === null) throw new Error(`missing body shade: ${mode}`);
  return {
    l: Number(match[1]),
    c: Number(match[2]),
    h: Number(match[3]),
    alpha: Number(match[4]),
  };
}

function band(mode: Mode): { label: string; rgb: Rgb }[] {
  const canvas = toLinear(resolve("--surface-canvas", mode));
  const base = toLinear(resolve("--surface-base", mode));
  const entries = [
    { label: "canvas", rgb: canvas },
    { label: "base", rgb: base },
  ];
  for (const thickness of ["thin", "regular", "thick"] as const) {
    const fill = fillColor(mode, thickness);
    entries.push({ label: `${thickness} on canvas`, rgb: composite(fill, canvas) });
    entries.push({ label: `${thickness} on base`, rgb: composite(fill, base) });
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
    const applied = { ...fill, alpha: fill.alpha * (preset.materialAlpha ?? 0) };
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
  const wallpaper = resolve(mode === "light" ? "--p-paper-field" : "--p-night-field", mode);
  const pane = composite(
    { ...resolve("--surface-base", mode), alpha: BOOK_PANE_ALPHA },
    toLinear(wallpaper),
  );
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
      expect(resolve("--selected-edge", mode).alpha).toBe(0);
      for (const surface of surfaces) {
        expect(contrast(focus, surface)).toBeGreaterThanOrEqual(3);
        expect(contrast(checked, surface)).toBeGreaterThanOrEqual(3);
        expect(contrast(icon, surface)).toBeGreaterThanOrEqual(3);
      }
    }

    expect(utilitiesSource).toContain(
      "0 0 var(--focus-glow) color-mix(in srgb, var(--focus-color) 28%, transparent)",
    );
    expect(utilitiesSource).not.toContain("--focus-scale");
    expect(utilitiesSource).not.toContain("inset 0 0 0");
  });

  test("selected fill keeps ink at AA", () => {
    for (const mode of ["light", "dark"] as const) {
      const ink = toLinear(resolve("--text-primary", mode));
      const fill = resolve("--selected-fill", mode);
      const tint = resolve("--state-selected-tint", mode);
      for (const surface of ["--surface-canvas", "--surface-base"] as const) {
        const selected = composite(fill, toLinear(resolve(surface, mode)));
        expect(contrast(ink, selected)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(ink, composite(tint, selected))).toBeGreaterThanOrEqual(4.5);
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

  test("primary keeps a neutral, readable pair", () => {
    for (const mode of ["light", "dark"] as const) {
      const primary = resolve("--primary", mode);
      expect(primary.c).toBeLessThanOrEqual(0.01);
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

  test("sheen climbs with thickness in both modes", () => {
    const tops = (map: Map<string, string>): number[] =>
      ["thin", "regular", "thick"].map((thickness) =>
        Number(map.get(`--material-sheen-top-${thickness}`)),
      );
    const light = tops(lightMaterial);
    const dark = tops(darkMaterial);
    expect(light).toEqual([0.2, 0.24, 0.28]);
    expect(dark).toEqual([0.05, 0.06, 0.07]);
  });

  test("keeps the shared CSS recipe on the neutral baseline", () => {
    expect(materialShared.get("--material-blur")).toBe("24px");
    expect(materialShared.get("--material-saturate")).toBe("1.4");
    expect(materialShared.get("--material-tint-alpha")).toBe("0.12");
    expect(materialShared.get("--material-alpha")).toBe("0.4");
    expect(materialShared.get("--material-backdrop")).toContain("var(--material-blur)");
    expect(materialShared.get("--material-backdrop")).toContain("var(--material-saturate)");
    expect(materialShared.get("--material-backdrop")).toContain("var(--material-blur-k");
    expect(materialShared.get("--material-specular")).toBe("1");
    expect(materialShared.get("--material-refraction")).toBe("0.18");
    expect(materialShared.get("--material-sheen")).toBe("1");
    expect(materialShared.get("--scrim-strength")).toBe("1");
    expect(materialShared.get("--material-thin-backdrop")).toBe(
      "blur(calc(var(--material-blur) * var(--material-blur-k, 1) * 0.7)) saturate(calc(var(--material-saturate) * 1.04))",
    );
    expect(materialShared.get("--material-regular-backdrop")).toBe(
      "blur(calc(var(--material-blur) * var(--material-blur-k, 1) * 0.9)) saturate(calc(var(--material-saturate) * 1.01))",
    );
    expect(materialShared.get("--material-thick-backdrop")).toBe("var(--material-backdrop)");
    expect(materialShared.get("--material-chrome-backdrop")).toBe("var(--material-backdrop)");
    expect(materialShared.get("--material-opaque-backdrop")).toBe("none");
  });

  test("derives tint and scrim from the theme instead of literals", () => {
    expect(materialSource).not.toContain("--material-tint-rgb");
    expect(materialShared.get("--material-tint")).toContain("var(--surface-base)");
    expect(materialShared.get("--material-tint")).not.toMatch(/(?:oklch|rgb|hsl)\(/);
    for (const mode of [lightMaterial, darkMaterial]) {
      expect(mode.get("--scrim")).toContain("var(--scrim-strength)");
      expect(mode.has("--material-tint")).toBe(false);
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

  test("keeps the layout background crisp and the rim light", () => {
    expect(materialSource).not.toContain("--ambient-filter");
    expect(utilitiesSource).not.toMatch(/\.ambient-canvas::before\s*{[^}]*filter:/);
    expect(utilitiesSource).not.toMatch(/url\(["']?\/wallpapers/);
    expect(materialSheetSource).toMatch(
      /backdrop-filter:\s*var\(--(?:surface|material)-backdrop\)/,
    );
    expect(materialSource).not.toContain("--material-rim-line");
    expect(materialSource).not.toMatch(/inset 0 0 0 1px oklch/);
    expect(materialSource).not.toContain("inset 0 0 0 1px");
    expect(materialSource).not.toContain("--control-border");
    expect(materialShared.get("--light-azimuth")).toBe("348deg");
    expect(materialShared.get("--light-span")).toBe("96");
    expect(materialShared.get("--light-lobe")).toBe("28");
    expect(materialShared.get("--light-fill-azimuth")).toBe("calc(var(--light-azimuth) + 180deg)");
    expect(materialShared.get("--light-bounce-azimuth")).toBe(
      "calc(var(--light-azimuth) + 180deg)",
    );
    expect(materialShared.get("--light-fill-strength")).toBe("0.28");
    expect(materialShared.get("--light-bounce-strength")).toBe("0.18");
    expect(materialShared.get("--light-ambient-tint")).toBe("0.04");
    expect(materialShared.get("--light-rim-width")).toMatch(/^(?:1|0\.5)px$/);
    expect(materialShared.get("--material-occlusion")).toContain(
      "calc(-1 * var(--light-rim-width) * var(--surface-thickness))",
    );
    expect(materialShared.get("--material-occlusion")).toContain("var(--material-rim-occlusion)");
    expect(darkMaterial.has("--light-azimuth")).toBe(false);
    for (const material of ["thin", "regular", "thick"]) {
      expect(materialShared.get(`--material-${material}-shadow`)).toContain(
        "var(--material-rim-bloom)",
      );
      expect(materialShared.get(`--material-${material}-shadow`)).toContain(
        "var(--material-contact)",
      );
    }
    const chromeShadow = materialShared.get("--material-chrome-shadow") ?? "";
    expect(chromeShadow.match(/var\(--material-contact\)/g) ?? []).toHaveLength(2);
    expect(chromeShadow).not.toContain("var(--material-rim-bloom)");
    expect(materialShared.get("--material-opaque-shadow")).toBe("0 0 transparent");
    expect(materialSheetSource).not.toMatch(/--elev-(?:1|2)\b/);
    expect(materialSheetSource).toContain("box-shadow: var(--elev-3);");
    expect(materialSheetSource).not.toMatch(/border(?:-width|-style)?:\s*[^;]*1px/);
  });

  test("keeps inputs as wells, not outlined boxes", () => {
    for (const mode of ["light", "dark"] as const) {
      expect(resolve("--input", mode)).toEqual(resolve("--well-fill", mode));
      expect(resolve("--control-border", mode).alpha).toBe(0);
    }
  });

  test("keeps accent blue, primary neutral and data separate", () => {
    const accentHue = { light: 258, dark: 252 };
    for (const mode of ["light", "dark"] as const) {
      const accent = resolve("--accent", mode);
      expect(accent.h).toBeCloseTo(accentHue[mode], 0);
      expect(accent.alpha).toBeCloseTo(0.1, 5);
      for (const token of ["--accent-ink", "--brand"] as const) {
        const ink = resolve(token, mode);
        expect(ink.c).toBeGreaterThan(0.1);
        expect(ink.h).toBeGreaterThan(245);
        expect(ink.h).toBeLessThan(270);
      }
      expect(resolve("--brand", mode)).toEqual(resolve("--accent-ink", mode));
      const fill = resolve("--brand-fill", mode);
      const foreground = resolve("--brand-foreground", mode);
      expect(contrast(toLinear(foreground), toLinear(fill))).toBeGreaterThanOrEqual(4.5);
      expect(resolve("--info", mode)).toEqual(resolve("--brand", mode));
      expect(resolve("--primary", mode).c).toBeLessThanOrEqual(0.01);

      const tint = resolve("--surface-base", mode);
      expect(tint.c).toBeLessThanOrEqual(0.012);
    }
    for (const map of [lightSemantic, darkSemantic]) {
      expect(map.get("--data-series-1")).toMatch(/^oklch\(/);
    }
  });

  test("keeps gain a direction green and the data pair on one owner", () => {
    for (const mode of ["light", "dark"] as const) {
      const gain = resolve("--market-up", mode);
      expect(gain.h).toBeCloseTo(150, 0);
      expect(gain.c).toBeGreaterThanOrEqual(0.11);
    }
    expect(semanticShared.get("--color-data-up")).toBe("var(--gain)");
    expect(semanticShared.get("--color-data-down")).toBe("var(--loss)");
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

  test("keeps disabled on the shared opacity cut", () => {
    expect(semanticShared.get("--state-disabled-opacity")).toBe("0.5");
    expect(semanticShared.has("--cta-disabled-bg")).toBe(false);
    expect(semanticShared.has("--cta-disabled-ink")).toBe(false);
  });

  test("keeps orderbook depth on the gain/loss wash at AA", () => {
    for (const mode of ["light", "dark"] as const) {
      const alpha = Number((byMode[mode]("--depth-fill-opacity") ?? "").replace("%", "")) / 100;
      expect(alpha).toBeGreaterThan(0);
      expect(alpha).toBeLessThanOrEqual(0.17);
      for (const [fillToken, inkToken] of [
        ["--gain", "--book-up-ink"],
        ["--loss", "--book-down-ink"],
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

  test("layers hover neutral and selected as a neutral tint", () => {
    const hover = semanticShared.get("--state-hover-tint") ?? "";
    const selected = semanticShared.get("--state-selected-tint") ?? "";
    const selectedFill = semanticShared.get("--selected-fill") ?? "";
    expect(hover).toContain("8%");
    expect(hover).toContain("var(--text-primary)");
    expect(selected).toBe("var(--selected-fill)");
    expect(selectedFill).toContain("12%");
    expect(selectedFill).toContain("var(--text-primary)");
    expect(semanticShared.get("--control-hover-bg")).toBe("var(--state-hover-tint)");
    expect(semanticShared.get("--state-selected-fill")).toBe("var(--selected-fill)");
    expect(semanticShared.get("--selected-shadow")).toBe("inset 0 1px 0 0 var(--material-rim-top)");
    expect(materialSheetSource).toContain("var(--hover, 0) * 8%");
    expect(materialSheetSource).toContain("var(--sel, 0) * 12%");
    expect(materialSheetSource).toContain("var(--material-neutral-tint) var(--l-tint-strength)");
  });

  test("flattens nested material instead of stacking alpha", () => {
    expect(materialSheetSource).toMatch(
      /\[data-role="overlay"\]\[data-stack="material"\],\s*\[data-role="overlay"\] \[data-role="overlay"\]\s*{[^}]*--surface-fill:\s*var\(--material-opaque-fill\)[^}]*--surface-backdrop:\s*none/,
    );
    expect(materialSheetSource).toMatch(/\[data-role="overlay"\]\[data-stack="material"\]/);
    expect(materialShared.get("--material-opaque-edge")).toBe("0 0 transparent");
    expect(materialShared.get("--material-opaque-backdrop")).toBe("none");
  });

  test("elevates the dark mobile glass above the canvas and keeps muted ink at AA", () => {
    const light = refRecipe(mobileRefLight);
    const dark = refRecipe(mobileRefDark);
    const canvas = toLinear(resolve("--surface-canvas", "dark"));
    const canvasEncoded = canvas.map(encode);

    // The light recipe is untouched, so the dark pane is never a rename of it.
    expect(light.base).toEqual([246, 244, 239]);
    expect(light.highlight).toBeCloseTo(0.6, 5);
    expect(mobileRefLight.get("--glass-ref-alpha")).toBe("calc(var(--material-alpha) * 2.75)");
    expect(dark.base).toEqual([58, 55, 49]);
    expect(dark.fillAlpha("pill")).toBeLessThan(dark.fillAlpha("chrome"));
    expect(dark.fillAlpha("chrome")).toBeLessThan(dark.fillAlpha("overlay"));

    const mutedRaw = mobileRefDark.get("--muted-foreground") ?? "";
    expect(mutedRaw).toContain("var(--p-graphite-300)");
    const find: Lookup = (name) => mobileRefDark.get(name) ?? byMode.dark(name);
    const muted = toLinear(parseColor(mutedRaw, find));
    const ink = toLinear(resolve("--selected-ink", "dark"));

    for (const role of ["pill", "chrome", "overlay"] as const) {
      const fill = overSurface(dark.base, dark.fillAlpha(role), canvas);
      // A pane lighter than the page: at least 2.5x its luminance and a visible channel step.
      expect(luminance(fill)).toBeGreaterThanOrEqual(luminance(canvas) * 2.5);
      for (const index of [0, 1, 2] as const) {
        expect(encode(fill[index] ?? 0) - (canvasEncoded[index] ?? 0)).toBeGreaterThanOrEqual(0.07);
      }
      expect(contrast(muted, fill)).toBeGreaterThanOrEqual(4.5);
    }

    // The selected slot is the pane one step lighter under full-strength ink, never a white fill.
    const slotRaw = mobileRefDark.get("--nav-slot-selected-fill") ?? "";
    expect(slotRaw).toContain("var(--glass-ref-slot-base)");
    expect(slotRaw).not.toContain("var(--selected-fill)");
    const slotBase = (mobileRefDark.get("--glass-ref-slot-base") ?? "").split(/\s+/).map(Number);
    const slotAlpha = Number(/rgb\(var\(--glass-ref-slot-base\) \/ ([\d.]+)\)/.exec(slotRaw)?.[1]);
    expect(slotBase.every((channel) => channel > (dark.base[0] ?? 0))).toBe(true);
    const chrome = overSurface(dark.base, dark.fillAlpha("chrome"), canvas);
    const slot = overSurface(
      [slotBase[0] as number, slotBase[1] as number, slotBase[2] as number],
      slotAlpha,
      canvas,
    );
    expect(luminance(slot)).toBeGreaterThanOrEqual(luminance(chrome) * 2);
    expect(contrast(ink, slot)).toBeGreaterThanOrEqual(4.5);
  });
});
