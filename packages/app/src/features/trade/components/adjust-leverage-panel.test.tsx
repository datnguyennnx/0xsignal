/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { renderMarkup } from "../../../../test/render";
import { AdjustLeveragePanel } from "./adjust-leverage-panel";

const tagOf = (html: string, slot: string): string => {
  const at = html.indexOf(`data-slot="${slot}"`);
  if (at === -1) return "";
  const start = html.lastIndexOf("<", at);
  const end = html.indexOf(">", at);
  return html.slice(start, end + 1);
};

const classOf = (html: string, slot: string): string =>
  /class="([^"]*)"/.exec(tagOf(html, slot))?.[1] ?? "";

const attrOf = (html: string, slot: string, name: string): string =>
  new RegExp(`${name}="([^"]*)"`).exec(tagOf(html, slot))?.[1] ?? "";

interface PanelOverrides {
  leverage?: number;
  maxLeverage?: number;
  isDecreasingLeverage?: boolean;
}

const renderPanel = (overrides: PanelOverrides = {}): string =>
  renderMarkup(
    <AdjustLeveragePanel
      leverage={overrides.leverage ?? 10}
      maxLeverage={overrides.maxLeverage ?? 50}
      isDecreasingLeverage={overrides.isDecreasingLeverage ?? false}
      onSliderCommit={() => {}}
      onInputChange={() => {}}
    />,
  );

const blockBetween = (html: string, start: string, end: string): string => {
  const from = html.indexOf(start);
  const to = html.indexOf(end, from);
  return from === -1 || to === -1 ? "" : html.slice(from, to);
};

const PANEL = readFileSync(new URL("./adjust-leverage-panel.tsx", import.meta.url), "utf8");
const MODAL = readFileSync(new URL("./adjust-leverage-modal.tsx", import.meta.url), "utf8");
const DIALOG = readFileSync(new URL("../../../components/ui/dialog.tsx", import.meta.url), "utf8");
const BUTTON = readFileSync(new URL("../../../components/ui/button.tsx", import.meta.url), "utf8");
const MATERIAL = readFileSync(new URL("../../../styles/material.css", import.meta.url), "utf8");
const UTILITIES = readFileSync(new URL("../../../styles/utilities.css", import.meta.url), "utf8");
const SCALE = readFileSync(new URL("../../../styles/tokens.scale.css", import.meta.url), "utf8");

const PAINT_CLASS = /(?:^|\s)(?:border-|ring-|bg-|outline\b|shadow-\[)/;

function matchingBrace(source: string, open: number): number {
  let depth = 0;
  for (let index = open; index < source.length; index += 1) {
    if (source[index] === "{") depth += 1;
    else if (source[index] === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  throw new Error("unbalanced css block");
}

function declarationsOf(block: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const match of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    const [, name, value] = match;
    if (name !== undefined && value !== undefined) {
      map.set(name, value.replaceAll(/\s+/g, " ").trim());
    }
  }
  return map;
}

function rootInside(source: string, from: number, to: number): Map<string, string> {
  const at = source.indexOf(":root {", from);
  if (at === -1 || at > to) throw new Error("missing :root");
  const open = source.indexOf("{", at);
  return declarationsOf(source.slice(open + 1, matchingBrace(source, open)));
}

function splitTop(expr: string, operators: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < expr.length; index += 1) {
    const char = expr[index] ?? "";
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (
      depth === 0 &&
      operators.includes(char) &&
      (char === "," || (/\s/.test(expr[index - 1] ?? "") && /\s/.test(expr[index + 1] ?? "")))
    ) {
      parts.push(expr.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(expr.slice(start));
  return parts.map((part) => part.trim()).filter((part) => part.length > 0);
}

function scaleAt(
  viewport: number,
  overrides: Record<string, string> = {},
): (name: string) => number {
  const vars = rootInside(SCALE, 0, SCALE.length);
  const media = /@media\s*\(min-width:\s*(\d+)px\)\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = media.exec(SCALE)) !== null) {
    const open = SCALE.indexOf("{", match.index);
    const close = matchingBrace(SCALE, open);
    if (Number(match[1]) <= viewport) {
      for (const [name, value] of rootInside(SCALE, open, close)) vars.set(name, value);
    }
    media.lastIndex = close;
  }
  for (const [name, value] of Object.entries(overrides)) vars.set(name, value);

  const evaluateCalc = (expr: string, seen: Set<string>): number => {
    const sums = splitTop(expr, "+");
    if (sums.length > 1) {
      return sums.reduce((total, part) => total + evaluate(part, new Set(seen)), 0);
    }
    const products = splitTop(expr, "*");
    if (products.length > 1) {
      return products.reduce((total, part) => total * evaluate(part, new Set(seen)), 1);
    }
    return evaluate(expr, seen);
  };

  function evaluate(raw: string | undefined, seen = new Set<string>()): number {
    if (raw === undefined) throw new Error("missing token");
    const value = raw.trim();
    const variable = /^var\((--[a-z0-9-]+)(?:,\s*(.+))?\)$/i.exec(value);
    if (variable !== null) {
      const name = variable[1] ?? "";
      if (seen.has(name)) throw new Error(`cycle: ${name}`);
      seen.add(name);
      return evaluate(vars.get(name) ?? variable[2], seen);
    }
    const minMatch = /^min\((.+)\)$/i.exec(value);
    if (minMatch !== null) {
      return Math.min(...splitTop(minMatch[1] ?? "", ",").map((part) => evaluate(part)));
    }
    const clampMatch = /^clamp\((.+)\)$/i.exec(value);
    if (clampMatch !== null) {
      const [low = 0, preferred = 0, high = 0] = splitTop(clampMatch[1] ?? "", ",").map((part) =>
        evaluate(part, new Set(seen)),
      );
      return Math.min(Math.max(low, preferred), high);
    }
    const calcMatch = /^calc\((.+)\)$/i.exec(value);
    if (calcMatch !== null) return evaluateCalc(calcMatch[1] ?? "", seen);
    const rem = /^(-?[\d.]+)rem$/i.exec(value);
    if (rem !== null) return Number(rem[1]) * 16;
    const px = /^(-?[\d.]+)px$/i.exec(value);
    if (px !== null) return Number(px[1]);
    const vw = /^(-?[\d.]+)vw$/i.exec(value);
    if (vw !== null) return (Number(vw[1]) * viewport) / 100;
    if (/^-?[\d.]+$/.test(value)) return Number(value);
    throw new Error(`unsupported token value: ${value}`);
  }

  return (name) => {
    const raw = vars.get(name);
    if (raw === undefined) throw new Error(`missing token: ${name}`);
    return evaluate(raw);
  };
}

describe("adjust leverage composition", () => {
  const html = renderPanel();

  test("drops the fake Current row and every duplicated value", () => {
    expect(html).not.toContain("Current");
    expect(html).not.toContain("leverage-current-row");
    expect(PANEL).not.toContain("currentLeverage");
    expect(PANEL).not.toContain("isCross");
  });

  test("one field block owns the label row, input, slider, ticks and hint", () => {
    expect(html.match(/data-slot="leverage-field"/g)).toHaveLength(1);
    expect(html).not.toContain("leverage-input-row");
    expect(html).not.toContain("leverage-control-block");

    const field = blockBetween(html, 'data-slot="leverage-field"', 'data-slot="leverage-risk"');
    expect(field.indexOf('data-slot="leverage-label-row"')).toBeGreaterThan(-1);
    expect(field.indexOf('data-slot="input"')).toBeGreaterThan(
      field.indexOf('data-slot="leverage-label-row"'),
    );
    expect(field.indexOf('data-slot="slider"')).toBeGreaterThan(field.indexOf('data-slot="input"'));
    expect(field.indexOf('data-slot="leverage-ticks"')).toBeGreaterThan(
      field.indexOf('data-slot="slider"'),
    );
    expect(field.indexOf('data-slot="leverage-hint"')).toBeGreaterThan(
      field.indexOf('data-slot="leverage-ticks"'),
    );
  });

  test("runs the spacing ladder only, with no local values", () => {
    expect(classOf(html, "leverage-panel")).toContain("gap-stack");
    expect(classOf(html, "leverage-field")).toContain("gap-field");
    expect(classOf(html, "leverage-field")).toContain("px-(--control-px)");
    expect(classOf(html, "leverage-field")).toContain("py-(--field-gap)");
    expect(html).not.toContain("space-y-");
    expect(PANEL).not.toMatch(/\b(?:mt|mb|my|pt|pb|py|pl|pr|px)-\[/);
    expect(scaleAt(1392)("--field-gap")).toBe(8);
    expect(scaleAt(1392)("--gap-stack")).toBe(16.8);
  });

  test("the field row and its input stay one surface, the input paints nothing", () => {
    expect(attrOf(html, "leverage-field", "data-role")).toBe("control");
    expect(attrOf(html, "leverage-field", "data-material")).toBe("thin");
    expect(classOf(html, "leverage-field")).not.toMatch(PAINT_CLASS);
    expect(attrOf(html, "input", "data-role")).toBe("well");
    expect(PANEL).not.toContain("[--surface-fill:transparent]");
    expect(MATERIAL).toMatch(
      /\[data-role="control"\] :is\(\[data-slot="input"\], \[data-slot="native-select"\]\) \{[^}]*--surface-fill: transparent;[^}]*--surface-edge: 0 0 transparent;[^}]*--surface-shadow: 0 0 transparent;[^}]*background-image: none;[^}]*box-shadow: none;/,
    );
  });

  test("the value and its suffix read as one field", () => {
    expect(html).toMatch(/class="[^"]*w-14[^"]*text-right[^"]*"/);
    expect(html).toMatch(/>Leverage<\/label>/);
    expect(html.indexOf(">x</span>")).toBeGreaterThan(html.indexOf('data-slot="input"'));
  });

  test("the risk note is one compact line, not a glass section", () => {
    const risk = classOf(html, "leverage-risk");
    expect(risk).toContain("gap-(--control-gap)");
    expect(risk).toContain("items-start");
    expect(risk).toContain("text-semantic-danger-text");
    expect(risk).not.toMatch(PAINT_CLASS);
    expect(risk).not.toMatch(/\bpy-/);
    expect(PANEL).toContain("AlertNote");
    expect(PANEL).not.toMatch(/<Alert\s/);
    expect(html).toContain("Higher leverage increases the risk of liquidation.");
  });
});

describe("ticks derive from the linear lever scale", () => {
  test("renders five linear quarter marks and drops the 90% crowd", () => {
    const maxHtml = renderPanel({ maxLeverage: 40 });
    const tickBlock = blockBetween(
      maxHtml,
      'data-slot="leverage-ticks"',
      'data-slot="leverage-hint"',
    );
    const labels = [...tickBlock.matchAll(/>(\d+)x</g)].map((match) => Number(match[1]));
    expect(labels).toEqual([1, 10, 20, 30, 40]);
    expect(tickBlock).not.toContain("36x");
    expect(tickBlock).not.toContain("90");
  });

  test("each label sits at its value's linear position on the track", () => {
    const max = 40;
    const maxHtml = renderPanel({ maxLeverage: max });
    const tickBlock = blockBetween(
      maxHtml,
      'data-slot="leverage-ticks"',
      'data-slot="leverage-hint"',
    );
    const positions = [...tickBlock.matchAll(/style="left:([\d.]+)%"/g)].map((match) =>
      Number(match[1]),
    );
    expect(positions).toEqual([10, 20, 30].map((tick) => ((tick - 1) / (max - 1)) * 100));
  });

  test("first and last labels anchor to the track ends", () => {
    const tickBlock = blockBetween(
      renderPanel(),
      'data-slot="leverage-ticks"',
      'data-slot="leverage-hint"',
    );
    expect(tickBlock).toContain('class="absolute tabular-nums left-0"');
    expect(tickBlock).toContain('class="absolute tabular-nums right-0"');
  });
});

describe("modal reads header, field, note, action", () => {
  test("the description carries market, mode and the live value, delta only when changed", () => {
    expect(MODAL).toContain("currently ${currentLeverage}x");
    expect(MODAL).toContain("${currentLeverage}x → ${leverage}x");
    expect(MODAL).toContain('{isCross ? "Cross" : "Isolated"}');
    expect(MODAL).not.toContain("Maximum leverage is");
  });

  test("the single action is the filled primary, disabled when nothing changes", () => {
    expect(MODAL).toContain('variant="cta"');
    expect(MODAL).toContain("disabled={isPending || unchanged}");
    expect(MODAL).toContain("aria-describedby={unchanged ? reasonId : undefined}");
    expect(MODAL).toContain("Leverage is already {currentLeverage}x.");
    expect(MODAL).toContain("Set ${leverage}× leverage");
    expect(BUTTON).toMatch(/cta: "bg-primary text-primary-foreground/);
  });

  test("the frame carries no width class, so the layout rule owns it", () => {
    expect(MODAL).not.toMatch(/(?:^|\s)(?:w|min-w|max-w|size)-/);
    expect(MODAL).toContain('layout="form"');
    expect(MODAL).toContain("showCloseButton={false}");
  });

  test("the close sits in flow with the title, at the icon button size", () => {
    expect(MODAL).toContain("<DialogTitleRow>");
    expect(MODAL).toContain("<DialogCloseButton />");
    expect(DIALOG).toMatch(
      /function DialogCloseButton\(\) \{\s*return \(\s*<DialogClose render=\{<Button variant="dismiss" size="icon" aria-label="Close" \/>\}>/,
    );
    expect(DIALOG).toContain('"flex items-center justify-between gap-inline"');
    expect(scaleAt(1392)("--icon-btn")).toBe(40);
    expect(DIALOG.slice(DIALOG.indexOf("function DialogCloseButton")).slice(0, 240)).not.toContain(
      "absolute",
    );
  });

  test("opening focuses the surface, never the first input", () => {
    expect(DIALOG).toContain("initialFocus={popupRef}");
    expect(DIALOG).toContain("tabIndex={-1}");
    expect(DIALOG).toContain("const popupRef = React.useRef<HTMLDivElement | null>(null);");
    expect(DIALOG).not.toContain("autoFocus");
    expect(PANEL).not.toContain("autoFocus");
    expect(MODAL).not.toContain("autoFocus");
    expect(UTILITIES).toMatch(
      /\[data-slot="dialog-content"\]:focus-visible \{\s*box-shadow: revert-layer;/,
    );
    expect(UTILITIES).not.toMatch(/\[data-slot="dialog-content"\]:focus-visible \{[^}]*scale/);
  });
});
