/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const ROOT_PX = 16;
const STYLE = new URL("../tokens.scale.css", import.meta.url);
const SRC = new URL("../../", import.meta.url);

const scale = readFileSync(STYLE, "utf8");
const read = (path: string): string => readFileSync(new URL(path, SRC), "utf8");

const BACK_HEADER = read("components/mobile/mobile-back-header.tsx");
const WHALE_DETAIL = read("features/portfolio/mobile/mobile-whale-detail.tsx");
const SETTINGS_TITLE = read("features/settings/mobile/mobile-settings.tsx");
const ORDER_PRICE = read("features/trade/mobile/order-form/order-form-shared.tsx");
const TRADE_TRIGGER = read("features/trade/components/trade-dropdown-trigger.tsx");
const MOBILE_SHELL = read("layouts/mobile/mobile-shell.tsx");
const DESKTOP_SHELL = read("layouts/desktop/desktop-shell.tsx");
const MAIN_LAYOUT = read("layouts/main-layout.tsx");

const MOBILE_SCOPE = '[data-shell="mobile"]';

function declaration(name: string, source = scale): string {
  const match = new RegExp(`(?<![\\w-])${name}:\\s*([^;]+);`).exec(source);
  if (match?.[1] === undefined) throw new Error(`missing token ${name}`);
  return match[1].trim();
}

function scopeBlock(selector: string): string {
  const head = scale.indexOf(`${selector} {`);
  if (head < 0) throw new Error(`missing scope block ${selector}`);
  const open = scale.indexOf("{", head);
  const close = scale.indexOf("}", open);
  return scale.slice(open + 1, close);
}

function remPx(value: string): number {
  const match = /^(-?\d+(?:\.\d+)?)rem$/.exec(value);
  if (match?.[1] === undefined) throw new Error(`not a rem literal: ${value}`);
  return Number(match[1]) * ROOT_PX;
}

function dialPx(expression: string, k: number): number {
  const match = /^calc\((\d*\.?\d+)rem \* var\(--text-k, 1\)\)$/.exec(expression);
  if (match?.[1] === undefined) throw new Error(`not a text dial expression: ${expression}`);
  return Number(match[1]) * k * ROOT_PX;
}

const TEXT_K = Number(declaration("--text-k"));
const BASE_TITLE = declaration("--text-title-lg");
const MOBILE_BLOCK = scopeBlock(MOBILE_SCOPE);
const MOBILE_TITLE = declaration("--text-title-lg", MOBILE_BLOCK);
const DESKTOP_TITLE_PX = dialPx(BASE_TITLE, TEXT_K);
const MOBILE_TITLE_PX = remPx(MOBILE_TITLE);
const TITLE_LINE_PX = MOBILE_TITLE_PX * Number(declaration("--line-height-title-lg"));

describe("type scale title role", () => {
  test("the base title rides the text dial so desktop keeps its fitted reading size", () => {
    expect(BASE_TITLE).toBe("calc(1.21rem * var(--text-k, 1))");
    expect(BASE_TITLE).not.toMatch(/\d+px/);
    expect(DESKTOP_TITLE_PX).toBeCloseTo(17.0368, 5);
    expect(DESKTOP_TITLE_PX).toBeCloseTo(17.04, 2);
  });

  test("the mobile shell resolves the title to exactly 22px with no raw px", () => {
    expect(MOBILE_TITLE).toBe("1.375rem");
    expect(MOBILE_TITLE).not.toMatch(/\d+px/);
    expect(MOBILE_TITLE_PX).toBe(22);
  });

  test("the mobile scope overrides the size and nothing else in the pair", () => {
    expect(declaration("--line-height-title-lg")).toBe("1.2");
    expect(declaration("--tracking-title")).toBe("-0.01em");
    expect(MOBILE_BLOCK).not.toContain("--line-height-title-lg");
    expect(MOBILE_BLOCK).not.toContain("--tracking-title");
    expect(BASE_TITLE).not.toContain("1.375rem");
  });

  test("keeps one 22px step and leaves the reading sizes on the text dial", () => {
    expect(scale.match(/--text-[a-z-]+:\s*[^;]*1\.375rem/g)).toHaveLength(1);

    for (const name of [
      "--text-label",
      "--text-data",
      "--text-control",
      "--text-body",
      "--text-title",
      "--text-heading",
      "--text-display",
    ]) {
      expect(declaration(name)).toContain("var(--text-k, 1)");
    }
  });

  test("a page header title inherits the token through its title class", () => {
    expect(WHALE_DETAIL).toContain('titleClassName="text-(length:--text-title-lg)"');
    expect(BACK_HEADER).toContain("className={cn(TITLE_CLASS, titleClassName)}");
    expect(BACK_HEADER).toContain("leading-(--line-height-title-lg)");
    expect(BACK_HEADER).toContain("tracking-(--tracking-title)");
  });

  test("the page titles that still hold a literal agree with the mobile step", () => {
    expect(SETTINGS_TITLE).toContain(`text-[${MOBILE_TITLE}]`);
    expect(BACK_HEADER).toContain(`text-[${MOBILE_TITLE}]`);
  });
});

describe("title role scopes", () => {
  test("the desktop market symbol sits outside every mobile shell ancestor", () => {
    expect(TRADE_TRIGGER).toContain("text-(length:--text-title-lg)");
    expect(TRADE_TRIGGER).toContain("size-[calc(var(--text-title-lg)*1.2)]");
    expect(TRADE_TRIGGER).not.toMatch(/data-shell/);

    expect(MOBILE_SHELL).toContain('data-shell="mobile"');
    expect(DESKTOP_SHELL).toContain('data-shell="desktop"');
    expect(DESKTOP_SHELL).not.toContain('data-shell="mobile"');
    expect(MAIN_LAYOUT).toContain('data-shell={isMobile ? "mobile" : "desktop"}');
  });
});

describe("title role layout headroom", () => {
  test("the taller line still clears the pinned header and the fixed input rows", () => {
    expect(TITLE_LINE_PX).toBeCloseTo(26.4, 5);
    expect(BACK_HEADER).toContain("h-14 min-h-[56px]");
    expect(ORDER_PRICE).toContain("h-[32px]");
    expect(TITLE_LINE_PX).toBeLessThan(32);
  });
});
