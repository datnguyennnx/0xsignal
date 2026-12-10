/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const ROOT_PX = 16;

let cached: string | null = null;

function moduleCss(): string {
  cached ??= readFileSync(new URL("../module.css", import.meta.url), "utf8");
  return cached;
}

function entryCss(): string {
  return readFileSync(new URL("../../index.css", import.meta.url), "utf8");
}

function declarations(source: string, name: string): string[] {
  return [...source.matchAll(new RegExp(`${name}(?![\\w-])\\s*:\\s*([^;]+);`, "g"))].map((match) =>
    (match[1] ?? "").replaceAll(/\s+/g, " ").trim(),
  );
}

function tokenMap(source: string, radiusK: number): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const match of source.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    tokens.set(match[1] ?? "", (match[2] ?? "").replaceAll(/\s+/g, " ").trim());
  }
  tokens.set("--radius-k", String(radiusK));
  return tokens;
}

function firstOperator(
  expression: string,
  operators: readonly string[],
): { operator: string; index: number } | null {
  let found: { operator: string; index: number } | null = null;
  for (const operator of operators) {
    const index = expression.indexOf(operator);
    if (index < 0) continue;
    if (found === null || index < found.index) found = { operator, index };
  }
  return found;
}

function calcLength(
  expression: string,
  tokens: Map<string, string>,
  seen: ReadonlySet<string>,
): number {
  const sum = firstOperator(expression, [" + ", " - "]);
  if (sum !== null) {
    const left = calcLength(expression.slice(0, sum.index), tokens, seen);
    const right = calcLength(expression.slice(sum.index + sum.operator.length), tokens, seen);
    return sum.operator === " + " ? left + right : left - right;
  }
  const product = firstOperator(expression, [" * ", " / "]);
  if (product !== null) {
    const left = calcLength(expression.slice(0, product.index), tokens, seen);
    const right = calcLength(
      expression.slice(product.index + product.operator.length),
      tokens,
      seen,
    );
    return product.operator === " * " ? left * right : left / right;
  }
  return length(expression, tokens, seen);
}

function length(
  value: string,
  tokens: Map<string, string>,
  seen: ReadonlySet<string> = new Set<string>(),
): number {
  const text = value.replaceAll(/\s+/g, " ").trim();
  const rem = /^(-?\d+(?:\.\d+)?)rem$/.exec(text);
  if (rem !== null) return Number(rem[1]) * ROOT_PX;
  const px = /^(-?\d+(?:\.\d+)?)px$/.exec(text);
  if (px !== null) return Number(px[1]);
  const bare = /^(-?\d+(?:\.\d+)?)$/.exec(text);
  if (bare !== null) return Number(bare[1]);
  const reference = /^var\((--[\w-]+)(?:,\s*(.+))?\)$/.exec(text);
  if (reference !== null) {
    const name = reference[1] ?? "";
    if (seen.has(name)) throw new Error(`unresolved ${name}`);
    const declared = tokens.get(name) ?? reference[2];
    if (declared === undefined) throw new Error(`unresolved ${name}`);
    return length(declared, tokens, new Set([...seen, name]));
  }
  const range = /^clamp\((.+),\s*(.+),\s*(.+)\)$/.exec(text);
  if (range !== null) {
    return Math.min(
      Math.max(length(range[1] ?? "", tokens, seen), length(range[2] ?? "", tokens, seen)),
      length(range[3] ?? "", tokens, seen),
    );
  }
  const extreme = /^(max|min)\((.+),\s*(.+)\)$/.exec(text);
  if (extreme !== null) {
    const values = [length(extreme[2] ?? "", tokens, seen), length(extreme[3] ?? "", tokens, seen)];
    return extreme[1] === "max" ? Math.max(...values) : Math.min(...values);
  }
  const calc = /^calc\((.+)\)$/.exec(text);
  if (calc !== null) return calcLength(calc[1] ?? "", tokens, seen);
  throw new Error(`unresolved length: ${text}`);
}

function pxValue(source: string, name: string, radiusK = 1): number {
  const value = declarations(source, name)[0] ?? "";
  return length(value, tokenMap(source, radiusK));
}

function declares(source: string, name: string): boolean {
  return new RegExp(`(?:^|[\\s;{])${name}\\s*:`, "m").test(source);
}

describe("module family", () => {
  test("declares the module height, inner height, gap, and inset", () => {
    const css = moduleCss();

    for (const name of ["--module-h", "--module-inner-h", "--module-gap", "--module-inset"]) {
      expect(declarations(css, name)).toHaveLength(1);
    }
  });

  test("pins the nominal module geometry to 48, 32, 14, and 8 at a 16px root", () => {
    const css = moduleCss();

    expect(pxValue(css, "--module-h")).toBe(48);
    expect(pxValue(css, "--module-inner-h")).toBe(32);
    expect(pxValue(css, "--module-gap")).toBe(14);
    expect(pxValue(css, "--module-inset")).toBe(8);
    expect(pxValue(css, "--module-h") - pxValue(css, "--module-inner-h")).toBe(
      2 * pxValue(css, "--module-inset"),
    );
  });

  test("fits the module pill inside the app header at the nominal density", () => {
    const tokens = `${readFileSync(new URL("../tokens.scale.css", import.meta.url), "utf8")}\n${moduleCss()}`;

    const pill = pxValue(tokens, "--module-h");
    expect(pill).toBe(48);
    expect(pill).toBeLessThanOrEqual(pxValue(tokens, "--app-header-height"));
  });

  test("derives the 18px inner radius from the 26px module radius and 8px inset", () => {
    const css = moduleCss();

    expect(pxValue(css, "--module-r")).toBe(26);
    expect(declarations(css, "--module-r-inner")[0]).toMatch(
      /^(?:max\()?calc\(.+ - var\(--module-inset\)\)(?:, 0px\))?$/,
    );
    expect(pxValue(css, "--module-r") - pxValue(css, "--module-inset")).toBe(18);
  });

  test("scales the module radius and its inner radius with the radius preset", () => {
    const css = moduleCss();

    expect(declarations(css, "--module-r")[0]).toContain("var(--radius-k)");
    expect(declarations(css, "--module-r-inner")[0]).toContain("var(--radius-k)");
    expect(pxValue(css, "--module-r")).toBe(26);
    expect(pxValue(css, "--module-r", 2)).toBe(52);
    expect(pxValue(css, "--module-r-inner")).toBe(18);
    expect(pxValue(css, "--module-r-inner", 2)).toBe(44);
  });

  test("leaves the inner-radius floor to the shape contract", () => {
    const css = moduleCss();

    expect(declares(css, "--r-inner")).toBe(false);
    expect(declares(css, "--radius-inset")).toBe(false);
  });

  test("loads the module family from the stylesheet entry", () => {
    expect(entryCss()).toContain("./styles/module.css");
  });
});
