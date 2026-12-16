/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { within } from "@testing-library/react";
import { createElement, useState } from "react";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import { stubModule, type ModuleStubScope } from "../../../../test/isolate";

import { initialSheetValues } from "../lib/alert-sheet-model";
import { buildQuickRule, shiftPriceByPercent, type SheetFormValues } from "../lib/rule-build";

const formFactorModules = {
  index: await import("@/lib/form-factor"),
  hook: await import("@/lib/form-factor/use-form-factor"),
};

let formFactor: "compact" | "expanded" = "compact";
const formFactorScopes: ModuleStubScope[] = [
  stubModule(formFactorModules.index, () => ({ useFormFactor: () => formFactor })),
  stubModule(formFactorModules.hook, () => ({ useFormFactor: () => formFactor })),
];

const { FullAlertForm } = await import("./full-alert-form");

function DirectionHarness() {
  const [values, setValues] = useState<SheetFormValues>(() => initialSheetValues("BTC", 100_000));
  return createElement(
    "div",
    null,
    createElement(FullAlertForm, {
      values,
      onChange: (patch: Partial<SheetFormValues>) => {
        setValues((previous) => ({ ...previous, ...patch }));
      },
      previewCount: undefined,
      pxDecimals: 2,
    }),
    createElement("output", { "data-testid": "operator" }, values.operator),
  );
}

afterEach(() => {
  cleanup();
});

afterAll(() => {
  for (const scope of formFactorScopes) scope.restore();
});

describe("quick alert rule", () => {
  test("maps the repeat checkbox and the percent chips onto a price rule", () => {
    const once = buildQuickRule({
      symbol: "BTC",
      operator: "above",
      value: 101_000,
      repeatEvery10Min: false,
    });
    expect(once).toMatchObject({
      kind: "price",
      once: true,
      cooldown_seconds: 0,
      for_seconds: 0,
      expires_at: null,
      condition: { subject: "price:BTC", op: "gte", value: 101_000 },
    });

    const repeated = buildQuickRule({
      symbol: "BTC",
      operator: "below",
      value: 95_000,
      repeatEvery10Min: true,
    });
    expect(repeated).toMatchObject({ once: false, cooldown_seconds: 600 });

    expect(shiftPriceByPercent(100_000, 1)).toBe(101_000);
    expect(shiftPriceByPercent(100_000, 5)).toBe(105_000);
    expect(shiftPriceByPercent(100_000, -1)).toBe(99_000);
    expect(shiftPriceByPercent(100_000, -5)).toBe(95_000);
  });
});

describe("full alert direction", () => {
  test("uses the card sheet on compact and applies the choice", () => {
    formFactor = "compact";
    const view = renderDom(createElement(DirectionHarness));
    const trigger = view.getByRole("button", { name: /^Price direction/ });

    expect(trigger.tagName).toBe("BUTTON");
    expect(trigger.dataset.slot).toBe("picker-trigger");
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(trigger);
    const sheet = view.getByRole("dialog", { name: "Price direction" });
    expect(sheet.dataset.presentation).toBe("sheet");
    expect(view.queryByRole("menu")).toBeNull();
    const group = within(sheet).getByRole("radiogroup", { name: "Price direction" });
    expect(within(group).getAllByRole("radio")).toHaveLength(2);
    expect((within(group).getByRole("radio", { name: "above" }) as HTMLInputElement).checked).toBe(
      true,
    );
    fireEvent.click(within(group).getByRole("radio", { name: "below" }));

    expect(view.getByTestId("operator").textContent).toBe("below");
    expect(trigger.getAttribute("aria-label")).toBe("Price direction: below");
  });

  test("keeps the native select on expanded", () => {
    formFactor = "expanded";
    const view = renderDom(createElement(DirectionHarness));
    const select = view.getByRole("combobox", { name: "Price direction" });

    expect(select.tagName).toBe("SELECT");
    fireEvent.change(select, { target: { value: "below" } });

    expect(view.getByTestId("operator").textContent).toBe("below");
  });
});
