/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { toRgb, toRgba } from "./color";

const COLOR_SOURCE = readFileSync(new URL("./color.ts", import.meta.url), "utf8");

describe("toRgb", () => {
  test("maps oklch white to hex", () => {
    expect(toRgb("oklch(1 0 0)")).toBe("#ffffff");
  });

  test("maps oklch black to hex", () => {
    expect(toRgb("oklch(0 0 0)")).toBe("#000000");
  });

  test("maps a known chromatic oklch to its exact rgb", () => {
    expect(toRgb("oklch(0.628 0.2577 29.23)")).toBe("#ff0000");
  });

  test("passes hex through unchanged", () => {
    expect(toRgb("#abc")).toBe("#abc");
    expect(toRgb("#aabbccdd")).toBe("#aabbccdd");
  });

  test("passes rgb()/rgba() through unchanged", () => {
    expect(toRgb("rgb(1, 2, 3)")).toBe("rgb(1, 2, 3)");
    expect(toRgb("rgba(1, 2, 3, 0.5)")).toBe("rgba(1, 2, 3, 0.5)");
  });

  test("falls back to the ink token chain, never a literal", () => {
    const chain = /const FALLBACK_TOKENS = \[([^\]]+)\]/.exec(COLOR_SOURCE)?.[1];
    expect(chain?.split(",").map((token) => token.trim().replaceAll('"', ""))).toEqual([
      "--ink",
      "--text-primary",
      "--data-axis",
    ]);
    expect(COLOR_SOURCE).toContain('const FALLBACK_VAR = "var(--ink)";');
    expect(COLOR_SOURCE).not.toMatch(/#636363|rgb\(99,\s*99,\s*99\)/i);

    for (const value of ["color-mix(in srgb, red, blue)", "transparent", "oklch(0.5 abc 0)", ""]) {
      expect(toRgb(value)).toBe("var(--ink)");
    }
  });

  test("preserves alpha from oklch tokens", () => {
    expect(toRgb("oklch(0.628 0.2577 29.23 / 0.15)")).toBe("rgba(255, 0, 0, 0.15)");
  });
});

describe("toRgba", () => {
  test("applies alpha to a hex color", () => {
    expect(toRgba("#0f0", 0.05)).toBe("rgba(0, 255, 0, 0.05)");
  });

  test("applies alpha to an oklch token", () => {
    expect(toRgba("oklch(0.628 0.2577 29.23)", 0.5)).toBe("rgba(255, 0, 0, 0.5)");
  });
});
