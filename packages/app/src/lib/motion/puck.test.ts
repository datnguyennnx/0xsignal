/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { puckBox } from "./puck";

describe("puck geometry", () => {
  test("maps the active cell into track space", () => {
    expect(puckBox(140, 40, 100, 300)).toEqual({ x: 40, width: 40 });
  });

  test("clamps the travel inside the track", () => {
    expect(puckBox(90, 40, 100, 300)).toEqual({ x: 0, width: 40 });
    expect(puckBox(380, 40, 100, 300)).toEqual({ x: 260, width: 40 });
  });

  test("never returns a negative or oversized pill", () => {
    expect(puckBox(120, 400, 100, 300)).toEqual({ x: 0, width: 300 });
    expect(puckBox(120, -10, 100, 300)).toEqual({ x: 20, width: 0 });
  });
});
