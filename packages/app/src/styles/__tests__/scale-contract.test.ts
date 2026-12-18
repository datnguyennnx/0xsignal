/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const STYLE_DIR = fileURLToPath(new URL("..", import.meta.url));
const SRC_DIR = fileURLToPath(new URL("../../", import.meta.url));

const REDUCED = "@media (prefers-reduced-motion: reduce)";

const SCALE_DECLARATION = /(?<![\w-])scale\s*:/;
const SCALE_DATA = /scaleX\s*\(/g;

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

function blockBody(source: string, query: string): string {
  const range = blockRanges(source, query)[0];
  if (range === undefined) throw new Error(`missing block: ${query}`);
  return source.slice(range[0], range[1]);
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

interface DataHit {
  file: string;
  line: number;
  text: string;
}

function dataHits(): DataHit[] {
  const hits: DataHit[] = [];
  for (const path of sourceFiles(SRC_DIR)) {
    const text = readFileSync(path, "utf8");
    for (const match of text.matchAll(SCALE_DATA)) {
      hits.push({
        file: path.slice(SRC_DIR.length).replace(/^\//, ""),
        line: lineAt(text, match.index ?? 0),
        text: match[0].replaceAll(/\s+/g, " "),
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

describe("data scale", () => {
  test("keeps scaleX confined to the orderbook widget", () => {
    const hits = dataHits();
    expect(hits).toHaveLength(1);
    expect(hits[0]?.file.endsWith("orderbook-widget-shared.ts")).toBe(true);
    expect(hits[0]?.text).toBe("scaleX(");
    expect(hits[0]?.line).toBeGreaterThan(0);
  });
});

describe("device scale matrix", () => {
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
