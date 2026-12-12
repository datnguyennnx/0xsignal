/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const STYLE_DIR = fileURLToPath(new URL("..", import.meta.url));
const SRC_DIR = fileURLToPath(new URL("../../", import.meta.url));

const COARSE =
  "@media (hover: none) and (pointer: coarse) and (prefers-reduced-motion: no-preference)";
const REDUCED = "@media (prefers-reduced-motion: reduce)";

const SCALE_DECLARATION = /(?<![\w-])scale\s*:/;
const SCALE_CLASS = /\bscale-(?:\d+|\[[^\]]+\])/g;
const SCALE_DATA = /scaleX\s*\(/g;

const STRUCTURAL_SELECTOR =
  /\[data-slot="(?:dialog|dropdown-menu|popover|tooltip)-content"\]|\.segmented-indicator|\.nav-active-pill/;

const MOBILE_SCALE_SELECTOR = /\.mobile-|\[data-menu-trigger\]/;

type Category = "coarse" | "mobile" | "structural" | "reduced" | "data";
type Kind = "property" | "transform" | "class" | "data";

interface Hit {
  file: string;
  line: number;
  text: string;
  kind: Kind;
  category: Category | null;
  rule?: string;
}

interface Sheet {
  name: string;
  text: string;
}

const SHEETS: Sheet[] = readdirSync(STYLE_DIR)
  .filter((name) => name.endsWith(".css"))
  .map((name) => ({ name, text: readFileSync(join(STYLE_DIR, name), "utf8") }));

const UTILITIES = SHEETS.find((sheet) => sheet.name === "utilities.css")?.text ?? "";
const A11Y = SHEETS.find((sheet) => sheet.name === "a11y.css")?.text ?? "";

function lineAt(source: string, index: number): number {
  return source.slice(0, index).split("\n").length;
}

function blockRanges(source: string, query: string): [number, number][] {
  const ranges: [number, number][] = [];
  let from = 0;
  for (;;) {
    const start = source.indexOf(query, from);
    if (start === -1) return ranges;
    const open = source.indexOf("{", start);
    let depth = 0;
    let end = -1;
    for (let i = open; i < source.length; i += 1) {
      if (source[i] === "{") depth += 1;
      else if (source[i] === "}") {
        depth -= 1;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end === -1) throw new Error(`unclosed block for ${query}`);
    ranges.push([start, end]);
    from = end + 1;
  }
}

function inRanges(index: number, ranges: [number, number][]): boolean {
  return ranges.some(([start, end]) => index >= start && index <= end);
}

function blockBody(source: string, query: string): string {
  const range = blockRanges(source, query)[0];
  if (range === undefined) throw new Error(`missing block: ${query}`);
  return source.slice(range[0], range[1]);
}

function ruleAt(source: string, index: number): string {
  const open = source.lastIndexOf("{", index);
  if (open === -1) return "";
  const previous = Math.max(source.lastIndexOf("}", open), source.lastIndexOf(";", open));
  return source
    .slice(previous + 1, open)
    .replaceAll(/\/\*[\s\S]*?\*\//g, "")
    .replaceAll(/\s+/g, " ")
    .trim();
}

function insideKeyframes(source: string, index: number): boolean {
  return inRanges(index, blockRanges(source, "@keyframes"));
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "node_modules" || entry.name === "__tests__") return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    if (!/\.(ts|tsx)$/.test(entry.name)) return [];
    if (/\.(test|spec)\.(ts|tsx)$/.test(entry.name)) return [];
    return [path];
  });
}

function classify(sheet: Sheet, index: number, kind: Kind): Category | null {
  if (kind === "data") return "data";
  if (inRanges(index, blockRanges(sheet.text, REDUCED))) return "reduced";
  if (inRanges(index, blockRanges(sheet.text, COARSE))) return "coarse";
  if (kind === "property" && MOBILE_SCALE_SELECTOR.test(ruleAt(sheet.text, index))) return "mobile";
  if (kind === "transform") {
    if (insideKeyframes(sheet.text, index)) return "structural";
    if (STRUCTURAL_SELECTOR.test(ruleAt(sheet.text, index))) return "structural";
  }
  return null;
}

function styleHits(): Hit[] {
  const hits: Hit[] = [];
  for (const sheet of SHEETS) {
    for (const match of sheet.text.matchAll(
      /(?<![\w-])scale\s*:|transform:\s*scale\s*\([^)]*\)/g,
    )) {
      const index = match.index ?? 0;
      const kind: Kind = match[0].includes("transform") ? "transform" : "property";
      hits.push({
        file: sheet.name,
        line: lineAt(sheet.text, index),
        text: match[0].replaceAll(/\s+/g, " "),
        kind,
        category: classify(sheet, index, kind),
        rule: ruleAt(sheet.text, index),
      });
    }
  }
  return hits;
}

function classHits(): Hit[] {
  const hits: Hit[] = [];
  for (const path of sourceFiles(SRC_DIR)) {
    const text = readFileSync(path, "utf8");
    for (const match of text.matchAll(SCALE_CLASS)) {
      hits.push({
        file: path.slice(SRC_DIR.length).replace(/^\//, ""),
        line: lineAt(text, match.index ?? 0),
        text: match[0],
        kind: "class",
        category: null,
      });
    }
  }
  return hits;
}

function dataHits(): Hit[] {
  const hits: Hit[] = [];
  for (const path of sourceFiles(SRC_DIR)) {
    const text = readFileSync(path, "utf8");
    for (const match of text.matchAll(SCALE_DATA)) {
      hits.push({
        file: path.slice(SRC_DIR.length).replace(/^\//, ""),
        line: lineAt(text, match.index ?? 0),
        text: match[0].replaceAll(/\s+/g, " "),
        kind: "data",
        category: "data",
      });
    }
  }
  return hits;
}

function ruleBody(selector: string): string {
  const start = UTILITIES.indexOf(selector);
  expect(start).toBeGreaterThan(-1);
  return UTILITIES.slice(start, UTILITIES.indexOf("}", start));
}

describe("device scale matrix", () => {
  test("classifies every scale occurrence and rejects anything outside the matrix", () => {
    const hits = [...styleHits(), ...dataHits()];
    for (const hit of hits) {
      if (hit.category === null) {
        throw new Error(`unclassified scale at ${hit.file}:${hit.line}: ${hit.text}`);
      }
    }

    const classes = classHits();
    if (classes.length > 0) {
      throw new Error(
        `scale utility class outside the matrix: ${classes
          .map((hit) => `${hit.file}:${hit.line} ${hit.text}`)
          .join(", ")}`,
      );
    }

    const by = (category: Category): Hit[] => hits.filter((hit) => hit.category === category);
    const coarse = by("coarse");
    const mobile = by("mobile");
    const structural = by("structural");
    const reduced = by("reduced");
    const data = by("data");

    expect(coarse).toHaveLength(2);
    expect(coarse.map((hit) => hit.text)).toEqual(["scale:", "scale:"]);

    expect(mobile).toHaveLength(3);
    expect(mobile.map((hit) => hit.rule)).toEqual([
      "[data-menu-trigger] .mobile-nav-icon-close",
      "[data-menu-trigger][data-open] .mobile-nav-icon-menu",
      "[data-menu-trigger][data-open] .mobile-nav-icon-close",
    ]);

    expect(structural).toHaveLength(3);
    expect(structural.map((hit) => hit.text)).toEqual([
      "transform: scale(1)",
      "transform: scale(0.96)",
      "transform: scale(0.98)",
    ]);

    expect(reduced).toHaveLength(1);
    expect(reduced[0]?.rule).toContain("[data-menu-trigger]");

    expect(data).toHaveLength(1);
    expect(data[0]?.file.endsWith("orderbook-widget-shared.ts")).toBe(true);
    expect(data[0]?.line).toBe(79);
  });

  test("keeps focus geometry-free on every device", () => {
    const focus = ruleBody(":focus-visible,\n");
    expect(focus).not.toMatch(SCALE_DECLARATION);
    expect(focus).not.toContain("--focus-scale");

    const active = ruleBody(":focus-visible:active,\n");
    expect(active).not.toMatch(SCALE_DECLARATION);

    for (const sheet of SHEETS) {
      expect(sheet.text).not.toContain("--focus-scale");
    }
  });

  test("gates press scale to touch and leaves the desktop rule paint-only", () => {
    const base = ruleBody(".press,\n");
    expect(base).not.toMatch(SCALE_DECLARATION);
    expect(base).toContain("transition: var(--motion-state)");

    const coarse = blockBody(UTILITIES, COARSE);
    expect(coarse).toContain("scale: calc(1 - (1 - var(--press-scale)) * var(--press, 0))");
    expect(coarse).toContain('.press,\n    [data-role="control"]');
    expect(coarse).toContain(".press:active,");

    const owners = SHEETS.flatMap((sheet) => [...sheet.text.matchAll(/--press-scale\s*:/g)]);
    expect(owners).toHaveLength(1);
    expect(SHEETS.find((sheet) => /--press-scale\s*:/.test(sheet.text))?.name).toBe(
      "utilities.css",
    );
    expect(UTILITIES).toContain("--press-scale: 0.96;");
  });

  test("kills every transform under reduced motion", () => {
    const utilitiesReduced = blockRanges(UTILITIES, REDUCED).map(([start, end]) =>
      UTILITIES.slice(start, end),
    );
    expect(utilitiesReduced.some((block) => block.includes("transform: none"))).toBe(true);
    for (const block of utilitiesReduced) {
      for (const match of block.matchAll(/(?<![\w-])scale\s*:\s*([^;]+);/g)) {
        expect(match[1]?.trim()).toBe("none");
      }
    }

    const a11yReduced = blockBody(A11Y, REDUCED);
    expect(a11yReduced).toContain("animation: none");
    expect(a11yReduced).not.toMatch(SCALE_DECLARATION);
  });
});
