/// <reference types="bun-types" />
import { describe, expect, mock, test } from "bun:test";
import type { IPriceLine, ISeriesApi, SeriesType } from "lightweight-charts";

import {
  removePriceLines,
  syncPriceLines,
  type ChartPriceLine,
  type PriceLineState,
} from "./price-lines";

const emptyState = (): PriceLineState => ({ handles: [], styleKeys: [] });

type PriceLineSeries = Pick<ISeriesApi<SeriesType>, "createPriceLine" | "removePriceLine">;

interface FakeHandle {
  applyOptions: ReturnType<typeof mock>;
}

const COLORS: Record<string, string> = {
  "--gain": "#00ff00",
  "--loss": "#ff0000",
  "--muted-foreground": "#888888",
  "--accent-ink": "#0000ff",
};

const makeSeries = (): {
  series: PriceLineSeries;
  handles: FakeHandle[];
  createPriceLine: ReturnType<typeof mock>;
  removePriceLine: ReturnType<typeof mock>;
} => {
  const handles: FakeHandle[] = [];
  const createPriceLine = mock(() => {
    const handle: FakeHandle = { applyOptions: mock() };
    handles.push(handle);
    return handle as unknown as IPriceLine;
  });
  const removePriceLine = mock();
  return {
    series: { createPriceLine, removePriceLine } as unknown as PriceLineSeries,
    handles,
    createPriceLine,
    removePriceLine,
  };
};

const line = (price: number, overrides: Partial<ChartPriceLine> = {}): ChartPriceLine => ({
  price,
  tone: "gain",
  emphasis: "subject",
  ...overrides,
});

describe("syncPriceLines", () => {
  test("moves an unchanged line in place instead of recreating it", () => {
    const { series, handles, createPriceLine, removePriceLine } = makeSeries();
    const state = emptyState();

    syncPriceLines(series, state, [line(100)], COLORS);
    expect(createPriceLine).toHaveBeenCalledTimes(1);
    expect(handles[0]?.applyOptions).not.toHaveBeenCalled();

    syncPriceLines(series, state, [line(101)], COLORS);

    expect(createPriceLine).toHaveBeenCalledTimes(1);
    expect(removePriceLine).not.toHaveBeenCalled();
    expect(handles[0]?.applyOptions).toHaveBeenCalledTimes(1);
    expect(handles[0]?.applyOptions.mock.calls[0]?.[0]).toMatchObject({ price: 101 });
  });

  test("removes and recreates only when the line set changes", () => {
    const { series, createPriceLine, removePriceLine } = makeSeries();
    const state = emptyState();

    syncPriceLines(series, state, [line(100), line(200)], COLORS);
    expect(createPriceLine).toHaveBeenCalledTimes(2);

    syncPriceLines(series, state, [line(100), line(300, { tone: "loss" })], COLORS);

    expect(removePriceLine).toHaveBeenCalledTimes(2);
    expect(createPriceLine).toHaveBeenCalledTimes(4);
  });

  test("cleanup removes every drawn line", () => {
    const { series, handles, createPriceLine, removePriceLine } = makeSeries();
    const state = emptyState();

    syncPriceLines(series, state, [line(100), line(200)], COLORS);
    expect(createPriceLine).toHaveBeenCalledTimes(2);

    removePriceLines(series, state);

    expect(removePriceLine.mock.calls.map(([handle]) => handle)).toEqual(handles);
  });
});
