/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

function source(path: string): string {
  return readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), "utf8");
}

const button = source("components/ui/button.tsx");
const tabs = source("components/ui/tabs.tsx");
const dialog = source("components/ui/dialog.tsx");
const sidePanel = source("components/side-panel.tsx");
const picker = source("features/asset-detail/mobile/mobile-market-picker-page.tsx");
const marketRow = source("features/asset-detail/mobile/market-picker/market-picker-row.tsx");

const DESKTOP_SCALE = /(?<![\w-])scale-(?:x-|y-|\d|\[)|transform:\s*scale\(/;

const PICKER_ROW = (() => {
  const start = marketRow.indexOf("data-market-row");
  const end = marketRow.indexOf("</button>", start);
  if (start === -1 || end === -1) throw new Error("scale-contract: market row button not found");
  return marketRow.slice(start, end);
})();

describe("desktop scale contract", () => {
  test("interactive primitives carry no scale transform for a fine pointer", () => {
    for (const [name, text] of [
      ["button.tsx", button],
      ["tabs.tsx", tabs],
      ["dialog.tsx", dialog],
      ["side-panel.tsx", sidePanel],
      ["mobile-market-picker-page.tsx", picker],
      ["market-picker-row.tsx", marketRow],
    ] as const) {
      expect({ name, scale: DESKTOP_SCALE.test(text) }).toEqual({ name, scale: false });
    }
  });

  test("dialog keeps the sheet scale for touch only", () => {
    expect(dialog).toContain("pointer-fine:data-starting-style:transform-none!");
    expect(dialog).toContain("pointer-fine:data-ending-style:transform-none!");
    expect(dialog).not.toMatch(/data-starting-style:scale-/);
    expect(dialog).not.toMatch(/data-ending-style:scale-/);
  });

  test("enabled controls point and disabled controls refuse", () => {
    for (const text of [button, tabs]) {
      expect(text).toContain("cursor-pointer");
      expect(text).toContain("disabled:cursor-not-allowed");
      expect(text).toContain("aria-disabled:cursor-not-allowed");
    }
    expect(button).toContain("motion-control");
    expect(tabs).toContain("motion-control");
  });

  test("market rows expose pressed and focus states without hover-only styling", () => {
    expect(PICKER_ROW).toContain("data-market-row={row.rawCoin}");
    expect(PICKER_ROW).toContain("onClick={() => {");
    expect(PICKER_ROW).toContain("min-h-[60px]");
    expect(PICKER_ROW).toContain("focus-ring");
    expect(PICKER_ROW).toContain("tap-highlight");
    expect(PICKER_ROW).toContain("active:bg-(--control-hover-bg)");
    expect(PICKER_ROW).toContain("data-[active=false]:hover:bg-(--control-hover-bg)");
    expect(PICKER_ROW).toContain('aria-current={active ? "true" : undefined}');
  });
});
