/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, useState } from "react";

import { formatPrice } from "@/core/utils/formatters";
import { SENTENCE_PARSE_DEBOUNCE_MS } from "@/lib/timing";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import { stubModule } from "../../../../test/isolate";

import { FullAlertForm } from "../components/full-alert-form";
import { deriveSheet, initialSheetValues, RULE_LIMIT } from "./alert-sheet-model";
import { buildSheetRule, type SheetFormValues } from "./rule-build";

const formValues = (overrides: Partial<SheetFormValues> = {}): SheetFormValues => ({
  ...initialSheetValues(undefined, undefined),
  ...overrides,
});

interface PreviewCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

let previewCandles: PreviewCandle[] | undefined;
let previewIsError = false;
let previewIsPending = false;
const previewEnabledCalls: boolean[] = [];

const candleHistoryModule = await import("@/features/trade/hooks/use-candle-history");
const candleHistoryScope = stubModule(candleHistoryModule, () => ({
  useCandleHistory: (_symbol: string, _interval: string, _limit: number, enabled: boolean) => {
    previewEnabledCalls.push(enabled);
    return { data: previewCandles, isError: previewIsError, isPending: previewIsPending };
  },
}));
const { usePricePreview } = await import("./preview");

function previewCandle(time: number, close: number): PreviewCandle {
  return { time, open: close, high: close, low: close, close, volume: 1 };
}

const PREVIEW_START = 1_700_000_000;

function previewHistory(spike: number): PreviewCandle[] {
  return Array.from({ length: 10_080 }, (_, index) =>
    previewCandle(PREVIEW_START + index * 60, index === 5 ? spike : 90_000),
  );
}

function quickRule(value: string) {
  return buildSheetRule(true, formValues({ symbol: "BTC", value }));
}

function resetPreview(candles: PreviewCandle[]): void {
  previewCandles = candles;
  previewIsError = false;
  previewIsPending = false;
  previewEnabledCalls.length = 0;
}

afterAll(() => {
  candleHistoryScope.restore();
});

describe("initialSheetValues", () => {
  test("defaults to an empty price form that cannot arm", () => {
    const values = initialSheetValues(undefined, undefined);

    expect(values).toStrictEqual({
      symbol: "",
      operator: "above",
      value: "",
      repeat: "once",
      expiry: "never",
      forSeconds: "0",
    });
    expect(deriveSheet(values, false, 0)).toMatchObject({
      numericValue: 0,
      hasPrice: false,
      canArm: false,
    });
  });

  test("seeds from a symbol and a price", () => {
    expect(initialSheetValues("btc", 101_234)).toStrictEqual({
      symbol: "BTC",
      operator: "above",
      value: "101234",
      repeat: "once",
      expiry: "never",
      forSeconds: "0",
    });
    expect(initialSheetValues("eth", undefined).value).toBe("");
  });
});

describe("deriveSheet", () => {
  test("reads a typed price into the quick title", () => {
    const readable = deriveSheet(formValues({ symbol: "btc", value: "99000" }), true, 0);

    expect(readable).toStrictEqual({
      numericValue: 99_000,
      hasPrice: true,
      canArm: true,
      quickLimitReached: false,
      quickTitle: `Alert at ${formatPrice(99_000)}`,
    });
  });

  test("treats a rule with no threshold as unarmable and untitled", () => {
    for (const value of ["", "  ", "0", "-5", "abc"]) {
      const derived = deriveSheet(formValues({ symbol: "BTC", value }), true, 0);

      expect(derived.hasPrice).toBe(false);
      expect(derived.canArm).toBe(false);
      expect(derived.quickTitle).toBe("New alert");
    }
  });

  test("requires both a symbol and a positive price to arm", () => {
    const noSymbol = deriveSheet(formValues({ value: "100" }), false, 0);
    expect(noSymbol.canArm).toBe(false);

    const ready = deriveSheet(formValues({ symbol: "BTC", value: "100" }), false, 0);
    expect(ready.canArm).toBe(true);

    const blankPrice = deriveSheet(formValues({ symbol: "BTC", value: " " }), false, 0);
    expect(blankPrice.canArm).toBe(false);
  });

  test("closes the quick path at the rule limit and leaves the full path open", () => {
    const values = formValues({ symbol: "BTC", value: "100" });

    expect(deriveSheet(values, true, RULE_LIMIT - 1).quickLimitReached).toBe(false);
    expect(deriveSheet(values, true, RULE_LIMIT).quickLimitReached).toBe(true);
    expect(deriveSheet(values, false, RULE_LIMIT).quickLimitReached).toBe(false);
    expect(deriveSheet(values, true, RULE_LIMIT).canArm).toBe(true);
  });
});

function readValues(container: HTMLElement): SheetFormValues {
  const text = container.querySelector('[data-testid="values"]')?.textContent ?? "";
  return JSON.parse(text) as SheetFormValues;
}

function flushDebounce(): Promise<void> {
  return act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, SENTENCE_PARSE_DEBOUNCE_MS + 50);
    });
  });
}

function typeSentence(view: ReturnType<typeof renderDom>, value: string): HTMLInputElement {
  const input = view.getByLabelText("Sentence") as HTMLInputElement;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input) as object, "value")?.set?.call(
    input,
    value,
  );
  fireEvent.focusIn(input);
  fireEvent.keyUp(input);
  fireEvent.change(input);
  return input;
}

function FormHarness() {
  const [values, setValues] = useState<SheetFormValues>(() => initialSheetValues("eth", 1_000));
  return createElement(
    "div",
    null,
    createElement(FullAlertForm, {
      values,
      onChange: (patch) => {
        setValues((previous) => ({ ...previous, ...patch }));
      },
      previewCount: undefined,
      pxDecimals: 2,
    }),
    createElement("output", { "data-testid": "values" }, JSON.stringify(values)),
  );
}

describe("sentence auto-fill", () => {
  afterEach(() => {
    cleanup();
  });

  test("fills parsed fields after the debounce", async () => {
    const view = renderDom(createElement(FormHarness));

    typeSentence(view, "BTC above 100000");
    await flushDebounce();

    expect(readValues(view.container)).toMatchObject({
      symbol: "BTC",
      operator: "above",
      value: "100000",
    });
  });

  test("parses on Enter and prevents the submit", () => {
    const view = renderDom(createElement(FormHarness));
    const input = typeSentence(view, "SOL below 150");

    const dispatched = fireEvent.keyDown(input, { key: "Enter" });

    expect(dispatched).toBe(false);
    expect(readValues(view.container)).toMatchObject({
      symbol: "SOL",
      operator: "below",
      value: "150",
    });
  });

  test("leaves the form state untouched for unparseable input", async () => {
    const view = renderDom(createElement(FormHarness));
    const before = readValues(view.container);

    typeSentence(view, "make me a sandwich");
    await flushDebounce();

    expect(readValues(view.container)).toEqual(before);
  });
});

describe("price preview scheduling", () => {
  afterEach(() => {
    cleanup();
  });

  test("defers the full replay until the rule settles", async () => {
    resetPreview(previewHistory(110_000));
    const rule = quickRule("100000");

    const { result } = renderHook(() => usePricePreview(rule, true));

    expect(result.current).toBeUndefined();
    expect(previewEnabledCalls.at(-1)).toBe(false);

    await waitFor(() => {
      expect(result.current).toBe(1);
    });
    expect(previewEnabledCalls.some(Boolean)).toBe(true);
  });

  test("hides a stale count and recomputes when the rule changes", async () => {
    resetPreview(previewHistory(110_000));
    const { result, rerender } = renderHook(
      ({ rule }: { rule: ReturnType<typeof quickRule> }) => usePricePreview(rule, true),
      { initialProps: { rule: quickRule("100000") } },
    );

    await waitFor(() => {
      expect(result.current).toBe(1);
    });

    rerender({ rule: quickRule("150000") });

    expect(result.current).toBeUndefined();
    await waitFor(() => {
      expect(result.current).toBe(0);
    });
  });

  test("keeps the query disabled while closed and after close", async () => {
    resetPreview(previewHistory(110_000));
    const rule = quickRule("100000");
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) => usePricePreview(rule, enabled),
      { initialProps: { enabled: false } },
    );

    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, SENTENCE_PARSE_DEBOUNCE_MS + 20);
      });
    });
    expect(previewEnabledCalls.some(Boolean)).toBe(false);
    expect(result.current).toBeUndefined();

    rerender({ enabled: true });
    expect(result.current).toBeUndefined();
    await waitFor(() => {
      expect(result.current).toBe(1);
    });

    rerender({ enabled: false });
    expect(result.current).toBeUndefined();
    expect(previewEnabledCalls.at(-1)).toBe(false);
  });
});
