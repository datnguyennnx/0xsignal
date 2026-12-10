/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { keyResizeFrame } from "./resize-geometry";
import type { ResizeFrame } from "@/core/grid/types";

const BOUNDS = { minW: 4, minH: 4, maxW: 16, maxH: 16, minX: 0, minY: 0 };

function frame(x: number, y: number, w: number, h: number): ResizeFrame {
  return { x, y, w, h };
}

describe("keyResizeFrame", () => {
  test("shrinking stops at minW", () => {
    expect(keyResizeFrame("e", frame(0, 0, 4, 5), "ArrowLeft", BOUNDS)).toEqual(frame(0, 0, 4, 5));
  });

  test("growing stops at maxW", () => {
    expect(keyResizeFrame("e", frame(0, 0, 16, 5), "ArrowRight", BOUNDS)).toEqual(
      frame(0, 0, 16, 5),
    );
  });

  test("a mid-range press grows by one step", () => {
    expect(keyResizeFrame("e", frame(0, 0, 8, 5), "ArrowRight", BOUNDS)).toEqual(frame(0, 0, 9, 5));
  });

  test("a mid-range press shrinks by one step", () => {
    expect(keyResizeFrame("e", frame(0, 0, 8, 5), "ArrowLeft", BOUNDS)).toEqual(frame(0, 0, 7, 5));
  });

  test("a key that is not an arrow yields no frame", () => {
    expect(keyResizeFrame("e", frame(0, 0, 8, 5), "a", BOUNDS)).toBeNull();
    expect(keyResizeFrame("e", frame(0, 0, 8, 5), "Enter", BOUNDS)).toBeNull();
  });

  test("the west edge inverts the step and keeps the right edge fixed", () => {
    expect(keyResizeFrame("w", frame(4, 0, 8, 5), "ArrowRight", BOUNDS)).toEqual(frame(5, 0, 7, 5));
    expect(keyResizeFrame("w", frame(4, 0, 8, 5), "ArrowLeft", BOUNDS)).toEqual(frame(3, 0, 9, 5));
  });

  test("a step overshooting maxW on the west edge is clamped", () => {
    expect(keyResizeFrame("w", frame(4, 0, 8, 5), "ArrowLeft", { ...BOUNDS, maxW: 8 })).toEqual(
      frame(4, 0, 8, 5),
    );
  });

  test("minW wins when the left edge has less room than minW", () => {
    expect(keyResizeFrame("w", frame(1, 0, 4, 5), "ArrowLeft", { ...BOUNDS, minX: 2 })).toEqual(
      frame(1, 0, 4, 5),
    );
  });

  test("the bottom edge grows and the top edge pins its bottom", () => {
    expect(keyResizeFrame("s", frame(0, 0, 5, 8), "ArrowDown", BOUNDS)).toEqual(frame(0, 0, 5, 9));
    expect(keyResizeFrame("n", frame(0, 4, 5, 8), "ArrowDown", BOUNDS)).toEqual(frame(0, 5, 5, 7));
  });
});
