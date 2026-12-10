/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterEach, describe, expect, test } from "bun:test";
import { act } from "@testing-library/react";
import { createElement, useState } from "react";

import { formatPrice } from "@/core/utils/formatters";
import { SENTENCE_PARSE_DEBOUNCE_MS } from "@/lib/timing";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";

import { FullAlertForm } from "../components/full-alert-form";
import { deriveSheet, initialSheetValues, RULE_LIMIT } from "./alert-sheet-model";
import type { SheetFormValues } from "./rule-build";

const formValues = (overrides: Partial<SheetFormValues> = {}): SheetFormValues => ({
  ...initialSheetValues(undefined, undefined),
  ...overrides,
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
