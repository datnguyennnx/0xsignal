/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

function read(name: string): string {
  return readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
}

const scale = read("tokens.scale.css");
const utilities = read("utilities.css");
const moduleCss = read("module.css");

function declarations(source: string, name: string): string[] {
  return [...source.matchAll(new RegExp(`${name}(?![\\w-])\\s*:\\s*([^;]+);`, "g"))].map((match) =>
    (match[1] ?? "").replaceAll(/\s+/g, " ").trim(),
  );
}

interface Rule {
  selector: string;
  body: string;
}

function rules(source: string): Rule[] {
  return [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selector: (match[1] ?? "").replaceAll(/\s+/g, " ").trim(),
    body: match[2] ?? "",
  }));
}

function hasRule(source: string, selector: RegExp, declaration: string | RegExp): boolean {
  return rules(source).some(
    (rule) =>
      selector.test(rule.selector) &&
      (typeof declaration === "string"
        ? rule.body.includes(declaration)
        : declaration.test(rule.body)),
  );
}

const INNER_FLOOR = "max(calc(var(--r-outer) - var(--inset)), 0px)";

function firstDeclarations(...sources: string[]): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const source of sources) {
    for (const match of source.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      const name = match[1] ?? "";
      if (!tokens.has(name)) {
        tokens.set(name, (match[2] ?? "").replaceAll(/\s+/g, " ").trim());
      }
    }
  }
  return tokens;
}

const BASE = firstDeclarations(scale, utilities, moduleCss);

function calcLength(
  expression: string,
  tokens: Map<string, string>,
  seen: ReadonlySet<string>,
): number {
  for (const operator of [" * ", " / ", " - ", " + "]) {
    const index = expression.lastIndexOf(operator);
    if (index < 0) continue;
    const left = calcLength(expression.slice(0, index), tokens, seen);
    const right = calcLength(expression.slice(index + operator.length), tokens, seen);
    if (operator === " * ") return left * right;
    if (operator === " / ") return left / right;
    if (operator === " - ") return left - right;
    return left + right;
  }
  return length(expression, tokens, seen);
}

function length(
  value: string,
  tokens: Map<string, string>,
  seen: ReadonlySet<string> = new Set<string>(),
): number {
  const text = value.replaceAll("_", " ").replaceAll(/\s+/g, " ").trim();
  const rem = /^(-?\d+(?:\.\d+)?)rem$/.exec(text);
  if (rem !== null) return Number(rem[1]) * 16;
  const px = /^(-?\d+(?:\.\d+)?)px$/.exec(text);
  if (px !== null) return Number(px[1]);
  const bare = /^(-?\d+(?:\.\d+)?)$/.exec(text);
  if (bare !== null) return Number(bare[1]);
  const reference = /^var\((--[\w-]+)(?:,\s*(.+))?\)$/.exec(text);
  if (reference !== null) {
    const name = reference[1] ?? "";
    if (seen.has(name)) throw new Error(`radius cycle at ${name}`);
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

function ruleTokens(rule: Rule): Map<string, string> {
  const tokens = new Map(BASE);
  for (const match of rule.body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    tokens.set(match[1] ?? "", (match[2] ?? "").replaceAll(/\s+/g, " ").trim());
  }
  return tokens;
}

function remLiteral(name: string): number {
  const match = /([\d.]+)rem/.exec(declarations(scale, name)[0] ?? "");
  if (match === null) throw new Error(`missing rem literal on ${name}`);
  return Number(match[1]);
}

const SRC = fileURLToPath(new URL("../../", import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "__tests__" || entry.name === "node_modules") return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    if (!/\.(ts|tsx|css)$/.test(entry.name)) return [];
    if (/\.(test|spec)\.(ts|tsx)$/.test(entry.name)) return [];
    return [path];
  });
}

const sources = sourceFiles(SRC).map((path) => ({ path, text: readFileSync(path, "utf8") }));

const coarseAt = scale.indexOf("@media (pointer: coarse)");
const wideAt = scale.indexOf("@media (min-width: 2200px)");
const coarse = scale.slice(coarseAt, wideAt);
const fine = scale.slice(0, coarseAt) + scale.slice(wideAt);

describe("hit target", () => {
  test("raises the minimum only on coarse pointers", () => {
    expect(length(declarations(fine, "--hit-min")[0] ?? "", BASE)).toBe(0);
    expect(length(declarations(coarse, "--hit-min")[0] ?? "", BASE)).toBe(44);
  });

  test("owns the hit minimum in the shared hit layer", () => {
    expect(hasRule(utilities, /\.hit-area::before/, "min-width: var(--hit-min)")).toBe(true);
    expect(hasRule(utilities, /\.hit-area::before/, "min-height: var(--hit-min)")).toBe(true);
    expect(hasRule(utilities, /\.hit-frame/, "min-height: var(--hit-min)")).toBe(true);
    expect(hasRule(utilities, /\.hit-frame/, "padding-block:")).toBe(true);
  });
});

describe("concentric radius", () => {
  test("keeps the zero floor on true-flush inner radii and resolves the nested cases", () => {
    expect(declarations(scale, "--r-inner")).toEqual([INNER_FLOOR]);
    for (const rule of rules(utilities)) {
      if (!/--inset\s*:\s*0px/.test(rule.body)) continue;
      expect(rule.body).toMatch(
        /--r-inner:\s*max\(calc\(var\(--r-outer\) - var\(--inset\)\), 0px\)/,
      );
    }

    const px = (name: string): number => remLiteral(name) * 16;
    const inner = (outer: number, inset: number): number => Math.max(0, outer - inset);
    expect(inner(px("--radius-overlay"), px("--space-1"))).toBeCloseTo(14.4);
    expect(inner(px("--control-radius"), px("--space-1"))).toBeCloseTo(2.4);
    expect(inner(px("--control-radius"), 0)).toBeCloseTo(8);
    expect(inner(px("--radius-panel"), px("--space-4"))).toBeCloseTo(0);
    const ctlMd = remLiteral("--ctl-md");
    expect(ctlMd).toBe(2);
    expect(inner((ctlMd * 16) / 2, px("--space-1"))).toBeCloseTo(10.4);
  });

  test("keeps circle and trigger shapes free of an inset", () => {
    expect(hasRule(utilities, /\[data-shape="circle"\]/, "--r-outer: 50%;")).toBe(true);
    const triggers = rules(utilities).filter((rule) =>
      /\[data-slot="tabs-trigger"\]|\[data-slot="segmented"\] > \[data-role="control"\]/.test(
        rule.selector,
      ),
    );
    expect(triggers.length).toBeGreaterThan(0);
    for (const rule of triggers) expect(rule.body).not.toMatch(/--inset\s*:/);
  });

  test("insets panel cards against the zero floor", () => {
    for (const role of ["pane", "overlay"]) {
      const selector = new RegExp(`\\[data-role="${role}"\\] > \\[data-role="card"\\]`);
      expect(hasRule(utilities, selector, /--r-inner\s*:/)).toBe(true);
      expect(hasRule(utilities, selector, /border-radius:\s*var\(--r-inner\)/)).toBe(true);
    }
  });

  test("keeps nested cards and wells above the zero floor", () => {
    const offenders = rules(utilities)
      .filter((rule) => /--r-inner\s*:/.test(rule.body))
      .filter((rule) => {
        const tokens = ruleTokens(rule);
        if ((tokens.get("--r-inner") ?? "").trim() !== INNER_FLOOR) return false;
        const inset = length("var(--inset)", tokens);
        if (inset === 0) return false;
        return Math.max(length("var(--r-outer)", tokens) - inset, 0) === 0;
      })
      .map((rule) => rule.selector);

    for (const source of sources.filter((file) => file.path.endsWith(".tsx"))) {
      for (const match of source.text.matchAll(
        /\[--r-outer:([^\]]+)\][^"'`\n]*\[--inset:([^\]]+)\][^"'`\n]*\[--r-inner:max\(calc\(var\(--r-outer\)[ _]+[-+][ _]+var\(--inset\)\),\s*0px\)\]/g,
      )) {
        const tokens = new Map([
          ...BASE,
          ["--r-outer", (match[1] ?? "").replaceAll("_", " ")],
          ["--inset", (match[2] ?? "").replaceAll("_", " ")],
        ]);
        const inset = length("var(--inset)", tokens);
        if (inset === 0) continue;
        if (Math.max(length("var(--r-outer)", tokens) - inset, 0) === 0) {
          const line = source.text.slice(0, match.index).split("\n").length;
          offenders.push(`${source.path.slice(SRC.length)}:${line}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  test("keeps nested cards and wells on the app radius family", () => {
    const appRadii = (tokens: Map<string, string>): number[] => [
      length("var(--r-rect)", tokens),
      length("var(--radius-control)", tokens),
    ];
    const nested = rules(utilities).filter(
      (rule) =>
        /--r-outer\s*:/.test(rule.body) &&
        /--r-inner\s*:/.test(rule.body) &&
        /\[data-role="(?:pane|overlay)"\] > \[data-role="card"\]|\[data-role="well"\]/.test(
          rule.selector,
        ),
    );
    expect(nested.length).toBeGreaterThan(0);

    for (const rule of nested) {
      const tokens = ruleTokens(rule);
      const inset = length("var(--inset)", tokens);
      const inner = length("var(--r-inner)", tokens);
      expect(rule.body).toMatch(/--r-outer:\s*var\(--(?:r-rect|radius-control)\)/);
      if (inset > 0) {
        expect(inner).toBeGreaterThan(0);
        expect(appRadii(tokens)).toContain(inner);
      }
      if (inner === 0) expect(inset).toBe(0);
    }

    for (const source of sources.filter((file) => file.path.endsWith(".tsx"))) {
      for (const match of source.text.matchAll(
        /\[--r-outer:([^\]]+)\][^"'`\n]*\[--inset:([^\]]+)\][^"'`\n]*\[--r-inner:([^\]]+)\]/g,
      )) {
        const tokens = new Map([
          ...BASE,
          ["--r-outer", (match[1] ?? "").replaceAll("_", " ")],
          ["--inset", (match[2] ?? "").replaceAll("_", " ")],
          ["--r-inner", (match[3] ?? "").replaceAll("_", " ")],
        ]);
        const inset = length("var(--inset)", tokens);
        const inner = length("var(--r-inner)", tokens);
        if (inset > 0) {
          expect(inner).toBeGreaterThan(0);
          expect(appRadii(tokens)).toContain(inner);
        }
        if (inner === 0) expect(inset).toBe(0);
      }
    }
  });

  test("allows a zero radius only on true-flush surfaces", () => {
    for (const rule of rules(`${utilities}\n${scale}\n${moduleCss}`)) {
      const zero =
        /(?:^|[;{\s])border-radius\s*:\s*0(?:px)?\s*(?:;|$)/.test(rule.body) ||
        /--r-inner\s*:\s*0(?:px)?\s*(?:;|$)/.test(rule.body);
      if (!zero) continue;
      expect(
        /:fullscreen|:-webkit-full-screen|--inset\s*:\s*0px/.test(`${rule.selector} ${rule.body}`),
      ).toBe(true);
    }
  });
});
