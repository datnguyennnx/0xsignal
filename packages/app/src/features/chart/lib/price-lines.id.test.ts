/// <reference types="bun-types" />
import { describe, expect, mock, test } from "bun:test";
import type { IPriceLine, ISeriesApi, SeriesType } from "lightweight-charts";

import {
  removePriceLines,
  syncPriceLines,
  type ChartPriceLine,
  type PriceLineState,
} from "./price-lines";

const createPriceLineState = (): PriceLineState => ({ handles: [], styleKeys: [] });

type PriceLineSeries = Pick<ISeriesApi<SeriesType>, "createPriceLine" | "removePriceLine">;

interface FakeHandle {
  applyOptions: ReturnType<typeof mock>;
}

const asPriceLine = (handle: FakeHandle): IPriceLine => handle as unknown as IPriceLine;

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

const line = (
  id: string,
  price: number,
  overrides: Partial<ChartPriceLine> = {},
): ChartPriceLine => ({
  id,
  price,
  tone: "gain",
  emphasis: "subject",
  ...overrides,
});

const legacyLine = (price: number, overrides: Partial<ChartPriceLine> = {}): ChartPriceLine => ({
  price,
  tone: "gain",
  emphasis: "subject",
  ...overrides,
});

describe("syncPriceLines with ids", () => {
  test("keeps every handle when id lines are reordered", () => {
    const { series, handles, createPriceLine, removePriceLine } = makeSeries();
    const state = createPriceLineState();

    syncPriceLines(series, state, [line("a", 100), line("b", 200)], COLORS);
    const [handleA, handleB] = handles;

    syncPriceLines(series, state, [line("b", 150), line("a", 50)], COLORS);

    expect(createPriceLine).toHaveBeenCalledTimes(2);
    expect(removePriceLine).toHaveBeenCalledTimes(0);
    expect(state.handles[0]).toBe(asPriceLine(handleA));
    expect(state.handles[1]).toBe(asPriceLine(handleB));
    expect(handleA?.applyOptions.mock.calls.at(-1)?.[0]).toMatchObject({ price: 50 });
    expect(handleB?.applyOptions.mock.calls.at(-1)?.[0]).toMatchObject({ price: 150 });
  });

  test("applies a changed price and title in place for the same id", () => {
    const { series, handles, createPriceLine, removePriceLine } = makeSeries();
    const state = createPriceLineState();

    syncPriceLines(series, state, [line("a", 100, { title: "A" })], COLORS);
    const [handle] = handles;

    syncPriceLines(series, state, [line("a", 105, { title: "A2" })], COLORS);

    expect(createPriceLine).toHaveBeenCalledTimes(1);
    expect(removePriceLine).toHaveBeenCalledTimes(0);
    expect(state.handles[0]).toBe(asPriceLine(handle));
    expect(handle?.applyOptions).toHaveBeenCalledTimes(1);
    expect(handle?.applyOptions.mock.calls[0]?.[0]).toMatchObject({ price: 105, title: "A2" });
  });

  test("removes only the handle whose id disappeared", () => {
    const { series, handles, createPriceLine, removePriceLine } = makeSeries();
    const state = createPriceLineState();

    syncPriceLines(series, state, [line("a", 100), line("b", 200)], COLORS);
    const [handleA, handleB] = handles;

    syncPriceLines(series, state, [line("b", 201, { title: "B" })], COLORS);

    expect(createPriceLine).toHaveBeenCalledTimes(2);
    expect(removePriceLine).toHaveBeenCalledTimes(1);
    expect(removePriceLine.mock.calls[0]?.[0]).toBe(handleA);
    expect(state.handles).toHaveLength(1);
    expect(state.handles[0]).toBe(asPriceLine(handleB));
    expect(handleB?.applyOptions.mock.calls.at(-1)?.[0]).toMatchObject({ price: 201, title: "B" });
  });

  test("keeps the first entry when ids repeat, on every pass", () => {
    const { series, handles, createPriceLine, removePriceLine } = makeSeries();
    const state = createPriceLineState();

    syncPriceLines(
      series,
      state,
      [line("a", 100, { title: "first" }), line("a", 200, { title: "second" })],
      COLORS,
    );

    expect(createPriceLine).toHaveBeenCalledTimes(1);
    expect(removePriceLine).toHaveBeenCalledTimes(0);
    expect(createPriceLine.mock.calls[0]?.[0]).toMatchObject({ price: 100, title: "first" });

    syncPriceLines(
      series,
      state,
      [line("a", 100, { title: "first" }), line("a", 200, { title: "second" })],
      COLORS,
    );

    expect(createPriceLine).toHaveBeenCalledTimes(1);
    expect(removePriceLine).toHaveBeenCalledTimes(0);
    expect(state.handles[0]).toBe(asPriceLine(handles[0]));
  });

  test("rebuilds when an id set becomes id-less and leaves no stale handles", () => {
    const { series, handles, createPriceLine, removePriceLine } = makeSeries();
    const state = createPriceLineState();

    syncPriceLines(series, state, [line("a", 100), line("b", 200)], COLORS);
    const [handleA, handleB] = handles;

    syncPriceLines(series, state, [legacyLine(300)], COLORS);

    expect(removePriceLine).toHaveBeenCalledTimes(2);
    expect(removePriceLine.mock.calls[0]?.[0]).toBe(handleA);
    expect(removePriceLine.mock.calls[1]?.[0]).toBe(handleB);
    expect(createPriceLine).toHaveBeenCalledTimes(3);
    expect(state.ids).toBeUndefined();
    expect(state.handles).toHaveLength(1);
    expect(state.handles[0]).not.toBe(asPriceLine(handleA));

    syncPriceLines(series, state, [legacyLine(301)], COLORS);

    expect(createPriceLine).toHaveBeenCalledTimes(3);
    expect(removePriceLine).toHaveBeenCalledTimes(2);
    expect(handles[2]?.applyOptions.mock.calls.at(-1)?.[0]).toMatchObject({ price: 301 });
  });
});

describe("removePriceLines with ids", () => {
  test("clears id state so the next id set creates fresh handles", () => {
    const { series, handles, createPriceLine, removePriceLine } = makeSeries();
    const state = createPriceLineState();

    syncPriceLines(series, state, [line("a", 100), line("b", 200)], COLORS);
    const [handleA] = handles;

    removePriceLines(series, state);

    expect(removePriceLine).toHaveBeenCalledTimes(2);
    expect(state.handles).toHaveLength(0);
    expect(state.styleKeys).toHaveLength(0);
    expect(state.ids).toBeUndefined();

    syncPriceLines(series, state, [line("a", 100)], COLORS);

    expect(createPriceLine).toHaveBeenCalledTimes(3);
    expect(removePriceLine).toHaveBeenCalledTimes(2);
    expect(state.handles).toHaveLength(1);
    expect(state.handles[0]).not.toBe(asPriceLine(handleA));
    expect(handles[2]?.applyOptions).toHaveBeenCalledTimes(0);
  });
});
