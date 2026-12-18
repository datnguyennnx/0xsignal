/// <reference types="bun-types" />
import "../../../../test/setup";
import { describe, expect, test } from "bun:test";
import type { ChartDataPoint } from "@0xsignal/shared";

import { renderMarkup } from "../../../../test/render";

import CoinPriceSparkline from "./coin-price-sparkline";

const candle = (close: number, time: number): ChartDataPoint => ({
  time,
  open: close,
  high: close,
  low: close,
  close,
  volume: 0,
});

const markupFor = (closes: readonly number[]): string =>
  renderMarkup(<CoinPriceSparkline candles={closes.map((close, index) => candle(close, index))} />);

const strokeOf = (markup: string): string | undefined => /stroke="([^"]+)"/.exec(markup)?.[1];

const pathsOf = (markup: string): string[] =>
  [...markup.matchAll(/ d="([^"]+)"/g)].map((match) => match[1] ?? "");

describe("CoinPriceSparkline", () => {
  test("an empty series is flat, not a gain", () => {
    const markup = markupFor([]);

    expect(strokeOf(markup)).toBe("var(--muted-foreground)");
    expect(pathsOf(markup)).toEqual(["M 0 50 L 100 50 L 100 100 L 0 100 Z", "M 0 50 L 100 50"]);
  });

  test("a single finite close is flat", () => {
    const markup = markupFor([100]);

    expect(strokeOf(markup)).toBe("var(--muted-foreground)");
    expect(pathsOf(markup)[1]).toBe("M 0 50 L 100 50");
  });

  test("equal closes are flat even when repeated", () => {
    const markup = markupFor([100, 100, 100]);

    expect(strokeOf(markup)).toBe("var(--muted-foreground)");
    expect(pathsOf(markup)[1]).toBe("M 0 50 L 100 50");
  });

  test("an up series maps min and max to the full height", () => {
    const markup = markupFor([100, 110]);

    expect(strokeOf(markup)).toBe("var(--market-up)");
    expect(pathsOf(markup)).toEqual(["M 0 100 L 100 0 L 100 100 L 0 100 Z", "M 0 100 L 100 0"]);
  });

  test("a down series maps min and max to the full height", () => {
    const markup = markupFor([110, 100]);

    expect(strokeOf(markup)).toBe("var(--market-down)");
    expect(pathsOf(markup)[1]).toBe("M 0 0 L 100 100");
  });

  test("intermediate closes are mapped evenly across the width", () => {
    const markup = markupFor([10, 15, 20]);

    expect(pathsOf(markup)[1]).toBe("M 0 100 L 50 50 L 100 0");
  });

  test("non-finite closes are dropped before scale and path mapping", () => {
    const markup = markupFor([100, Number.NaN, 110]);

    expect(strokeOf(markup)).toBe("var(--market-up)");
    expect(pathsOf(markup)[1]).toBe("M 0 100 L 100 0");
  });

  test("a round trip is non-flat and keeps a directional tone", () => {
    const markup = markupFor([100, 120, 100]);

    expect(strokeOf(markup)).toBe("var(--market-up)");
    expect(pathsOf(markup)[1]).toBe("M 0 100 L 50 0 L 100 100");
  });

  test("overlays a positive live close on the final point", () => {
    const markup = renderMarkup(
      <CoinPriceSparkline candles={[candle(100, 1), candle(110, 2)]} liveClose={90} />,
    );

    expect(strokeOf(markup)).toBe("var(--market-down)");
    expect(pathsOf(markup)[1]).toBe("M 0 0 L 100 100");
  });

  test("ignores a non-positive live close", () => {
    const markup = renderMarkup(
      <CoinPriceSparkline candles={[candle(100, 1), candle(110, 2)]} liveClose={0} />,
    );

    expect(strokeOf(markup)).toBe("var(--market-up)");
    expect(pathsOf(markup)[1]).toBe("M 0 100 L 100 0");
  });
});
