/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { createElement, Profiler } from "react";

import { cleanup, renderDom } from "../../../../test/render";
import { stubModule } from "../../../../test/isolate";
import * as resizeObserverModule from "@/lib/resize-observer";

import {
  MAX_CHART_PERCENT,
  effectiveMaxPercent,
  stepRenderedPercent,
} from "./whale-coin-split-logic";

let resizeListener: ((entry: ResizeObserverEntry) => void) | undefined;
const resizeScope = stubModule(resizeObserverModule, () => ({
  observeResize: (element: Element, listener: (entry: ResizeObserverEntry) => void) => {
    if (element !== document.documentElement) resizeListener = listener;
    return () => {};
  },
}));
const splitSpecifier = "./whale-coin-split?isolated";
const { WhaleCoinSplit } = (await import(splitSpecifier)) as typeof import("./whale-coin-split");

afterEach(() => {
  resizeListener = undefined;
  cleanup();
});

afterAll(() => {
  resizeScope.restore();
});

const ROOT_16_RAIL_PX = 16 * 16;
const ROOT_24_RAIL_PX = 16 * 24;
const MIN_PERCENT = 55;

describe("effectiveMaxPercent", () => {
  test("root 16px, rail 256px: 1152px container caps at 77.78", () => {
    expect(effectiveMaxPercent(1152, ROOT_16_RAIL_PX)).toBeCloseTo(77.78, 2);
  });

  test("root 16px, rail 256px: 1280px and 1920px containers hit the 80% ceiling", () => {
    expect(effectiveMaxPercent(1280, ROOT_16_RAIL_PX)).toBe(MAX_CHART_PERCENT);
    expect(effectiveMaxPercent(1920, ROOT_16_RAIL_PX)).toBe(MAX_CHART_PERCENT);
  });

  test("zero-width container falls back to 80", () => {
    expect(effectiveMaxPercent(0, ROOT_16_RAIL_PX)).toBe(MAX_CHART_PERCENT);
  });

  test("root 24px, rail 384px: 1152px container caps at 66.67", () => {
    expect(effectiveMaxPercent(1152, ROOT_24_RAIL_PX)).toBeCloseTo(66.67, 2);
  });
});

describe("stepRenderedPercent", () => {
  test("ArrowLeft steps immediately from the clamped rendered share", () => {
    const rendered = 66.6667;
    const cap = effectiveMaxPercent(1152, ROOT_24_RAIL_PX);
    expect(stepRenderedPercent(rendered, -2, MIN_PERCENT, cap)).toBeCloseTo(64.67, 2);
  });

  test("ArrowRight at the max is a no-op", () => {
    expect(stepRenderedPercent(MAX_CHART_PERCENT, 2, MIN_PERCENT, MAX_CHART_PERCENT)).toBe(
      MAX_CHART_PERCENT,
    );
  });

  test("ArrowLeft clamps at the 55% floor", () => {
    expect(stepRenderedPercent(56, -2, MIN_PERCENT, MAX_CHART_PERCENT)).toBe(MIN_PERCENT);
    expect(stepRenderedPercent(MIN_PERCENT, -2, MIN_PERCENT, MAX_CHART_PERCENT)).toBe(MIN_PERCENT);
  });
});

describe("WhaleCoinSplit resize handling", () => {
  test("updates separator bounds on resize without a React re-render", () => {
    let commits = 0;
    const view = renderDom(
      createElement(
        Profiler,
        {
          id: "whale-coin-split",
          onRender: () => {
            commits += 1;
          },
        },
        createElement(WhaleCoinSplit, { coin: "BTC", chart: null, history: null }),
      ),
    );
    const separator = view.container.querySelector<HTMLElement>('[role="separator"]');
    if (separator === null) throw new Error("separator did not render");

    expect(commits).toBe(1);
    expect(separator.getAttribute("aria-valuenow")).toBe("70");
    expect(separator.getAttribute("aria-valuemax")).toBe("80");
    expect(separator.getAttribute("aria-valuetext")).toBe("70% chart width");

    if (resizeListener === undefined) throw new Error("resize observer did not subscribe");
    resizeListener({ contentRect: { width: 1152 } } as unknown as ResizeObserverEntry);

    expect(commits).toBe(1);
    expect(separator.getAttribute("aria-valuemax")).toBe("78");
    expect(separator.getAttribute("aria-valuenow")).toBe("70");
  });
});
