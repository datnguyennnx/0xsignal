/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

type Mode = "light" | "dark";
type Color = { l: number; c: number; h: number; alpha: number };

const read = (name: string): string => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

const primitiveSource = read("tokens.primitive.css");
const semanticSource = read("tokens.semantic.css");
const utilitiesSource = read("utilities.css");
const materialSource = read("material.css");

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

const LIGHT_AT = semanticSource.indexOf(":root,\n.light {");
const DARK_AT = semanticSource.indexOf(':is([data-theme="dark"], .dark)');

if (LIGHT_AT === -1 || DARK_AT === -1) throw new Error("semantic markers moved");

const primitive = declarations(primitiveSource);
const shared = declarations(semanticSource.slice(0, LIGHT_AT));
const light = declarations(semanticSource.slice(LIGHT_AT, DARK_AT));
const dark = declarations(semanticSource.slice(DARK_AT));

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
  light: lookup(light, shared, primitive),
  dark: lookup(dark, shared, primitive),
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

  const mix = /^color-mix\([^,]+,\s*(.+?)\s+[\d.]+%,\s*(?:transparent|[^)]+)\)$/.exec(value);
  if (mix !== null) {
    const inner = parseColor(mix[1] ?? "", find, seen);
    return inner;
  }

  throw new Error(`unsupported color: ${value}`);
}

function color(name: string, mode: Mode): Color {
  const raw = byMode[mode](name);
  if (raw === undefined) throw new Error(`missing token: ${name}`);
  return parseColor(raw, byMode[mode]);
}

const SRC = fileURLToPath(new URL("../../", import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "node_modules" || entry.name === "styles") return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    if (!/\.(ts|tsx)$/.test(entry.name)) return [];
    if (/\.(test|spec)\.(ts|tsx)$/.test(entry.name)) return [];
    return [path];
  });
}

const sources = sourceFiles(SRC).map((path) => ({ path, text: readFileSync(path, "utf8") }));

function offenders(pattern: RegExp): string[] {
  return sources.filter((file) => pattern.test(file.text)).map((file) => file.path);
}

function classNames(source: string): string[] {
  const found: string[] = [];
  for (const match of source.matchAll(
    /className=(?:"([^"]*)"|\{`([^`]*)`\}|\{cn\(([\s\S]*?)\)\})/g,
  )) {
    const value = match[1] ?? match[2] ?? match[3];
    if (value !== undefined) found.push(value);
  }
  return found;
}

const PAINT_CLASS = /(?:^|\s)(?:border-|ring-|bg-|outline\b|shadow-\[)/;

const MODAL_CHILDREN = [
  "features/trade/components/margin-mode-options.tsx",
  "features/trade/components/adjust-leverage-panel.tsx",
  "components/wallet-connect-options.tsx",
].map((path) => ({ path, text: readFileSync(join(SRC, path), "utf8") }));

const MARGIN_MODE_PATH = join(SRC, "features/trade/components/margin-mode-options.tsx");
const marginMode = readFileSync(MARGIN_MODE_PATH, "utf8");
const stateClasses = readFileSync(join(SRC, "lib/state-classes.ts"), "utf8");
const recipeConsumers = sources.filter((file) => file.text.includes("@/lib/state-classes"));

describe("state layers", () => {
  test("owns one moss glow ink for focus", () => {
    const declared = [...semanticSource.matchAll(/--focus-color\s*:\s*([^;]+);/g)];
    expect(declared).toHaveLength(1);
    expect(declared[0]?.[1]?.trim()).toBe("var(--accent-ink)");
    for (const mode of ["light", "dark"] as const) {
      expect(color("--focus-color", mode)).toEqual(color("--accent-ink", mode));
    }
  });

  test("paints the glow from opaque ink", () => {
    for (const mode of ["light", "dark"] as const) {
      expect(color("--focus-color", mode).alpha).toBe(1);
    }
    expect(shared.get("--ring")).toBe("var(--focus-color)");
  });

  test("owns one selected fill and aliases every selected surface to it", () => {
    const declared = [...semanticSource.matchAll(/--selected-fill\s*:\s*([^;]+);/g)];
    expect(declared).toHaveLength(1);

    for (const mode of ["light", "dark"] as const) {
      expect(byMode[mode]("--selected-fill")).toContain("var(--text-primary)");
      expect(byMode[mode]("--selected-fill")).toContain("11%");
      expect(byMode[mode]("--selected-fill")).not.toContain("accent");
      expect(color("--selected-fill", mode).c).toBeLessThanOrEqual(0.02);
    }
    expect(shared.get("--selected-ink")).toBe("var(--primary)");
    expect(shared.get("--state-selected-ink")).toBe("var(--primary)");
    for (const mode of ["light", "dark"] as const) {
      const ink = color("--state-selected-ink", mode);
      const info = color("--info", mode);
      expect(ink.h).toBeCloseTo(142.4, 0);
      expect(ink.c).toBeGreaterThanOrEqual(0.06);
      expect(Math.abs(ink.h - info.h) % 360).toBeGreaterThanOrEqual(90);
    }
    for (const alias of [
      "--state-selected-fill",
      "--control-active-bg",
      "--option-card-active-bg",
    ]) {
      expect(shared.get(alias)).toBe("var(--selected-fill)");
    }
  });

  test("keeps rest, hover and pressed on one ink ladder", () => {
    for (const [name, alpha] of [
      ["--state-rest-tint", "4.5%"],
      ["--state-hover-tint", "7%"],
      ["--state-pressed-tint", "11%"],
    ] as const) {
      expect(`${name}: ${shared.get(name) ?? ""}`).toContain("var(--text-primary)");
      expect(shared.get(name) ?? "").toContain(alpha);
    }
    for (const mode of ["light", "dark"] as const) {
      expect(color("--state-hover-tint", mode).c).toBeLessThanOrEqual(0.02);
    }
    expect(shared.get("--state-hover-fill")).toBe("var(--state-hover-tint)");
    expect(shared.get("--control-hover-bg")).toBe("var(--state-hover-tint)");
  });

  test("keeps ink and paper on one signed a/b side", () => {
    const ab = (entry: Color): [number, number] => [
      entry.c * Math.cos((entry.h * Math.PI) / 180),
      entry.c * Math.sin((entry.h * Math.PI) / 180),
    ];
    for (const mode of ["light", "dark"] as const) {
      const paper = ab(color("--surface-canvas", mode));
      for (const name of ["--text-primary", "--text-secondary"] as const) {
        expect({ mode, name, sign: Math.sign(ab(color(name, mode))[1]) }).toEqual({
          mode,
          name,
          sign: Math.sign(paper[1]),
        });
      }
    }
  });

  test("lets no component re-declare the selected paint", () => {
    expect(offenders(/aria-pressed:(?:bg-(?!\(--selected-fill\))|shadow-\[)/)).toEqual([]);
    expect(offenders(/aria-pressed:bg-(?:gain|loss)\b/)).toEqual([]);
    expect(offenders(/aria-pressed:bg-\(--(?:gain|loss)\)/)).toEqual([]);
    expect(offenders(/shadow-\[[^\]]*inset[^\]]*--material-rim/)).toEqual([]);
    expect(
      offenders(
        /(?:data-state|data-active|aria-selected|aria-checked)[^"'`\s]*:bg-(?:gain|loss)\b/,
      ),
    ).toEqual([]);
    for (const file of recipeConsumers) {
      expect(file.text).not.toMatch(
        /bg-\(--(?:selected-fill|state-selected-fill|option-card-active-bg|control-active-bg)\)/,
      );
    }
  });

  test("owns the selected recipe as material light, never a drawn edge", () => {
    expect(stateClasses).toMatch(
      /SELECTED_CARD_CLASS\s*=\s*"text-foreground shadow-\(--selected-shadow\)"/,
    );
    const surfaceRecipe = /SELECTED_SURFACE_CLASS\s*=\s*"([^"]*)"/.exec(stateClasses)?.[1] ?? "";
    expect(surfaceRecipe).toBe("text-foreground");
    expect(surfaceRecipe).not.toMatch(PAINT_CLASS);

    expect(materialSource).toMatch(/--l-sel-gain:\s*calc\(1 \+ 0\.75 \* var\(--sel, 0\)\)/);
    expect(materialSource).toMatch(/--l-rim:[\s\S]*?var\(--l-sel-gain\)/);
    expect(materialSource).toMatch(/--l-tint-strength:[\s\S]*?var\(--sel, 0\) \* 14%/);
  });

  test("lets the material stack own the option card boundary", () => {
    expect(utilitiesSource).not.toContain(".option-card");
    expect(materialSource).not.toContain(".option-card");

    const surfacePaint = /\[data-material\]\s*\{[^}]*}/.exec(materialSource)?.[0] ?? "";
    expect(surfacePaint).toContain("var(--surface-edge)");
    expect(surfacePaint).toContain("var(--material-inset-edge)");
    expect(surfacePaint).toContain("var(--material-inner-glow)");

    const controlRule = /\[data-role="control"\]\s*\{[^}]*}/.exec(materialSource)?.[0] ?? "";
    expect(controlRule).not.toMatch(/(?:^|[\s{;])border(?:-|:)/);
    expect(controlRule).toContain("--surface-light: var(--l-control-light)");
    expect(controlRule).toContain("--surface-key-strength: calc(var(--surface-key-raw)");
  });

  test("marks the selected margin card through the role channel and a non-colour cue", () => {
    expect(recipeConsumers.map((file) => file.path)).toContain(MARGIN_MODE_PATH);
    expect(marginMode).toMatch(/surfaceAttrs\(\{\s*role:\s*"control"\s*\}\)/);
    expect(marginMode).toContain("SELECTED_SURFACE_CLASS");
    expect(marginMode).toContain("aria-pressed");
    expect(marginMode).not.toContain("option-card");
    expect(marginMode).not.toContain("<Check");
    expect(marginMode).not.toContain("lucide-react");
    expect(marginMode).toContain("aria-describedby");
    expect(marginMode).toContain("sr-only");
    expect(marginMode).toMatch(/value === "isolated"[\s\S]*?Recommended/);
  });

  test("keeps every modal child on the role surface, free of drawn paint", () => {
    for (const file of MODAL_CHILDREN) {
      for (const names of classNames(file.text)) {
        expect({ path: file.path, paint: PAINT_CLASS.exec(names)?.[0] }).toEqual({
          path: file.path,
          paint: undefined,
        });
      }
      for (const constant of file.text.matchAll(
        /(?:ROW_CLASS|CARD_CLASS|CONNECT_ICON_TILE_CLASS)\s*=\s*"([^"]*)"/g,
      )) {
        expect(constant[1]).not.toMatch(PAINT_CLASS);
      }
    }

    expect(MODAL_CHILDREN[1]?.text.match(/surfaceRole="control"/g)).toHaveLength(1);
    expect(MODAL_CHILDREN[1]?.text).not.toContain('surfaceRole="well"');
  });

  test("lets no component re-declare the focus paint", () => {
    const paint = /focus-visible:[^"'`\s]*shadow-\[/;
    expect(
      sources.filter((file) => paint.test(file.text) && !file.text.includes("focus-delegated")),
    ).toEqual([]);
  });
});
