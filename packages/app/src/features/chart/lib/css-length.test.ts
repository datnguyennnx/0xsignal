/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import {
  buildLengthContext,
  evaluateLength,
  resolveLength,
  type LengthContext,
} from "./css-length";

const contextFor = (tokens: Record<string, string> = {}): LengthContext =>
  buildLengthContext(
    {
      fontSize: "16px",
      getPropertyValue: (token: string) => tokens[token] ?? "",
    },
    { widthPx: 1000, heightPx: 800 },
  );

describe("css length", () => {
  const context = contextFor();

  test("resolves px, rem and calc()/clamp()", () => {
    expect(evaluateLength("13px", context)).toBe(13);
    expect(evaluateLength("0.8125rem", context)).toBe(13);
    expect(evaluateLength("calc(0.75rem + 4px)", context)).toBe(16);
    expect(evaluateLength("clamp(12px, 13px, 14px)", context)).toBe(13);
  });

  test("resolves nested calc inside clamp", () => {
    expect(evaluateLength("clamp(12px, calc(0.75rem + 1vw), 20px)", context)).toBe(20);
    expect(evaluateLength("clamp(12px, calc(0.75rem + 1vw), 40px)", context)).toBe(22);
  });

  test("resolves a var chain that bottoms out at the depth cap", () => {
    const tokens: Record<string, string> = {};
    for (let index = 1; index < 8; index += 1) tokens[`--v${index}`] = `var(--v${index + 1})`;
    tokens["--v8"] = "16px";

    expect(evaluateLength("var(--v1)", contextFor(tokens))).toBe(16);
  });

  test("stops one link past the var depth cap and takes the fallback", () => {
    const tokens: Record<string, string> = {};
    for (let index = 1; index < 9; index += 1) tokens[`--v${index}`] = `var(--v${index + 1})`;
    tokens["--v9"] = "16px";
    const deep = contextFor(tokens);

    expect(evaluateLength("var(--v1)", deep)).toBeNaN();
    expect(evaluateLength("var(--v1, 7px)", deep)).toBe(7);
  });

  test("rejects an unknown unit", () => {
    expect(evaluateLength("12pt", context)).toBeNaN();
    expect(evaluateLength("calc(2 * 3ch)", context)).toBeNaN();
  });

  test("resolves negative values", () => {
    expect(evaluateLength("-4px", context)).toBe(-4);
    expect(evaluateLength("calc(4px - 12px)", context)).toBe(-8);
  });

  test("resolves var with fallback and viewport units", () => {
    const tokens: Record<string, string> = { "--text-k": "1" };
    const dataContext = contextFor(tokens);
    const dataToken = "calc(clamp(0.8125rem, 0.78rem + 0.13vw, 0.9375rem) * var(--text-k, 1))";

    expect(evaluateLength(dataToken, dataContext)).toBeCloseTo(13.78, 6);

    tokens["--text-k"] = "0.5";
    expect(evaluateLength(dataToken, dataContext)).toBeCloseTo(6.89, 6);
  });

  test("rejects empty input", () => {
    expect(evaluateLength("", context)).toBeNaN();
  });

  test("resolves the viewport min and max families", () => {
    expect(evaluateLength("10vmin", context)).toBe(80);
    expect(evaluateLength("10svmin", context)).toBe(80);
    expect(evaluateLength("10lvmin", context)).toBe(80);
    expect(evaluateLength("10vmax", context)).toBe(100);
  });

  test("resolves percent, ch and ex when the context carries the basis", () => {
    const sized: LengthContext = { ...context, percentBasisPx: 200, charWidthPx: 8, exHeightPx: 7 };
    expect(evaluateLength("25%", sized)).toBe(50);
    expect(evaluateLength("3ch", sized)).toBe(24);
    expect(evaluateLength("2ex", sized)).toBe(14);
  });

  test("resolves container units when the container is known", () => {
    const container: LengthContext = { ...context, containerWidthPx: 400, containerHeightPx: 300 };
    expect(evaluateLength("10cqw", container)).toBe(40);
    expect(evaluateLength("10cqh", container)).toBe(30);
  });

  test("names the unit that could not be resolved", () => {
    expect(resolveLength("25%", context)).toEqual({ status: "unresolved", unit: "%" });
    expect(resolveLength("3ch", context)).toEqual({ status: "unresolved", unit: "ch" });
    expect(resolveLength("10cqw", context)).toEqual({ status: "unresolved", unit: "cqw" });
    expect(resolveLength("12pt", context)).toEqual({ status: "unresolved", unit: "pt" });
    expect(resolveLength("calc(2 * 3ch)", context)).toEqual({
      status: "unresolved",
      unit: "ch",
    });
  });

  test("carries the px of a resolved length", () => {
    expect(resolveLength("13px", context)).toEqual({ status: "resolved", px: 13 });
  });
});
