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

describe("state layers", () => {
  test("keeps focus neutral and distinct from the moss selection", () => {
    for (const mode of ["light", "dark"] as const) {
      const focus = color("--focus-color", mode);
      const moss = color("--moss", mode);
      expect(focus.c).toBeLessThanOrEqual(0.02);
      expect(focus.c).toBeLessThan(moss.c);
      expect(focus).not.toEqual(moss);
    }
  });

  test("paints focus from opaque ink, never a translucent ring", () => {
    for (const mode of ["light", "dark"] as const) {
      expect(color("--focus-color", mode).alpha).toBe(1);
    }
    expect(shared.get("--ring")).toBe("var(--focus-color)");
  });

  test("owns one selected fill per mode and aliases every selected surface to it", () => {
    const declared = [...semanticSource.matchAll(/--selected-fill\s*:\s*([^;]+);/g)];
    expect(declared).toHaveLength(2);

    for (const mode of ["light", "dark"] as const) {
      expect(byMode[mode]("--selected-fill")).toContain("var(--moss)");
      expect(color("--selected-fill", mode).c).toBeGreaterThan(0.02);
    }
    for (const alias of [
      "--state-selected-fill",
      "--control-active-bg",
      "--option-card-active-bg",
    ]) {
      expect(shared.get(alias)).toBe("var(--selected-fill)");
    }
  });

  test("keeps rest and hover neutral instead of tinting them moss", () => {
    const hover = shared.get("--state-hover-tint") ?? "";
    expect(hover).not.toContain("var(--moss)");
    for (const mode of ["light", "dark"] as const) {
      expect(color("--state-hover-tint", mode).c).toBeLessThanOrEqual(0.02);
      expect(color("--state-hover-ink", mode)).toEqual(color("--text-primary", mode));
    }
    expect(shared.get("--state-hover-fill")).toBe("var(--state-hover-tint)");
    expect(shared.get("--control-hover-bg")).toBe("var(--state-hover-tint)");
  });

  test("lets no component re-declare the selected paint", () => {
    expect(offenders(/aria-pressed:(?:bg-|shadow-\[)/)).toEqual([]);
    expect(offenders(/aria-pressed:bg-(?:gain|loss)\b/)).toEqual([]);
    expect(offenders(/aria-pressed:bg-\(--(?:gain|loss)\)/)).toEqual([]);
    expect(offenders(/shadow-\[[^\]]*inset[^\]]*--material-rim/)).toEqual([]);
    expect(
      offenders(
        /(?:data-state|data-active|aria-selected|aria-checked)[^"'`\s]*:bg-(?:gain|loss)\b/,
      ),
    ).toEqual([]);
  });
});
