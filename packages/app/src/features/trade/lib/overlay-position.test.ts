/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { defaultRowHeightPx } from "./overlay-position";

describe("panel row height", () => {
  test("a row is the type-body line plus py-1 at the default density", () => {
    expect(defaultRowHeightPx(16)).toBe(32.2);
  });

  test("the row height follows the root font size", () => {
    expect(defaultRowHeightPx(20)).toBe(40.25);
  });
});
