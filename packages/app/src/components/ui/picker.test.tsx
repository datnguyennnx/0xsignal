/// <reference types="bun-types" />
import "../../../test/setup";
import { afterEach, describe, expect, test } from "bun:test";
import { act, fireEvent, within, type RenderResult } from "@testing-library/react";
import { useState, type ReactNode } from "react";

import { cleanup, renderDom } from "../../../test/render";
import { ChoiceCard, ChoiceCardGroup } from "./choice-card";
import {
  PICKER_SEARCH_THRESHOLD,
  Picker,
  PickerConfirmSheet,
  type PickerOption,
  type PickerSheetKind,
  type PickerTriggerVariant,
} from "./picker";
import { MobileSelect, NativeSelect } from "./native-select";

const makeOptions = (count: number): PickerOption[] =>
  Array.from({ length: count }, (_, index) => ({
    value: `v${index}`,
    label: `Option ${index + 1}`,
  }));

interface HarnessProps {
  readonly items?: readonly PickerOption[];
  readonly initial?: string;
  readonly variant?: PickerTriggerVariant;
  readonly presentation?: PickerSheetKind;
  readonly noneLabel?: string;
  readonly placeholder?: string;
  readonly title?: ReactNode;
}

function PickerHarness({
  items = makeOptions(3),
  initial = "v0",
  variant,
  presentation,
  noneLabel,
  placeholder,
  title,
}: HarnessProps) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <Picker
        label="Asset"
        value={value}
        options={items}
        onChange={setValue}
        {...(variant === undefined ? {} : { variant })}
        {...(presentation === undefined ? {} : { presentation })}
        {...(noneLabel === undefined ? {} : { noneLabel })}
        {...(placeholder === undefined ? {} : { placeholder })}
        {...(title === undefined ? {} : { title })}
      />
      <output data-testid="value">{value}</output>
    </>
  );
}

function triggerFor(view: RenderResult): HTMLElement {
  const trigger = view.container.querySelector<HTMLElement>('[data-slot="picker-trigger"]');
  if (trigger === null) throw new Error("the picker trigger did not render");
  return trigger;
}

function openSheet(view: RenderResult): HTMLElement {
  fireEvent.click(triggerFor(view));
  const sheet = view.queryByRole("dialog");
  if (sheet === null) throw new Error("the picker card sheet did not open");
  return sheet;
}

function cardFor(radio: HTMLElement): HTMLElement {
  const card = radio.closest<HTMLElement>('[data-slot="choice-card"]');
  if (card === null) throw new Error("the radio has no choice card surface");
  return card;
}

function expectNoSheet(): void {
  expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();
  expect(document.querySelector("[data-overlay-backdrop]")).toBeNull();
  expect(document.querySelector('[role="menu"]')).toBeNull();
}

const settle = async (): Promise<void> => {
  await act(async () => {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  });
};

afterEach(() => {
  cleanup();
  document.querySelector("#overlay-root")?.replaceChildren();
  document.body.style.overflow = "";
});

describe("picker trigger", () => {
  const TRIGGERS = [
    {
      variant: "chip" as const,
      surface: "bg-(--option-card-bg)",
      sizing: ["h-9", "max-w-[40%]"],
    },
    {
      variant: "row" as const,
      surface: "min-h-[3.25rem]",
      sizing: ["w-full"],
    },
  ];

  for (const { variant, surface, sizing } of TRIGGERS) {
    test(`the ${variant} trigger is a flat dialog button`, () => {
      const view = renderDom(<PickerHarness variant={variant} />);
      const trigger = triggerFor(view);

      expect(trigger.tagName).toBe("BUTTON");
      expect(trigger.getAttribute("role")).toBeNull();
      expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
      expect(trigger.getAttribute("aria-expanded")).toBe("false");
      expect(trigger.getAttribute("aria-controls")).toBeNull();
      expect(trigger.getAttribute("aria-label")).toBe("Asset: Option 1");
      expect(trigger.className).toContain("hit-area");
      expect(trigger.className).toContain(surface);
      for (const utility of sizing) expect(trigger.className).toContain(utility);
      expect(trigger.className).not.toContain("backdrop");
      expect(trigger.className).not.toContain("shadow");
      expect(trigger.querySelector("[data-slot=picker-chevron]")).not.toBeNull();
      expect(view.queryByRole("combobox")).toBeNull();
      expect(document.querySelector('[aria-haspopup="menu"]')).toBeNull();

      const sheet = openSheet(view);

      expect(trigger.getAttribute("aria-expanded")).toBe("true");
      expect(sheet.getAttribute("role")).toBe("dialog");
      expect(view.queryByRole("menu")).toBeNull();
    });
  }
});

describe("picker option count routes the presentation", () => {
  for (const count of [2, 4, 5, PICKER_SEARCH_THRESHOLD]) {
    test(`${count} options open the card sheet without search`, () => {
      const view = renderDom(<PickerHarness items={makeOptions(count)} />);
      const sheet = openSheet(view);

      expect(within(sheet).queryByRole("searchbox")).toBeNull();
      expect(within(sheet).getAllByRole("radio")).toHaveLength(count);
      expect(sheet.dataset.detent).toBe(count > 6 ? "large" : "medium");
      expect(view.queryByRole("menu")).toBeNull();
      expect(document.querySelector('[role="menu"]')).toBeNull();
    });
  }

  test("one or zero choices render a static value with no trigger and no sheet", () => {
    const single = renderDom(<PickerHarness items={makeOptions(1)} />);
    expect(single.queryByRole("button")).toBeNull();
    expect(document.querySelector('[data-slot="picker-trigger"]')).toBeNull();
    const singleValue = single.container.querySelector<HTMLElement>('[data-slot="picker-static"]');
    expect(singleValue?.textContent).toBe("Asset: Option 1");

    fireEvent.click(singleValue ?? document.body);
    expect(single.queryByRole("dialog")).toBeNull();
    expectNoSheet();
    single.unmount();

    const empty = renderDom(<PickerHarness items={[]} initial="" placeholder="USDC" />);
    expect(empty.queryByRole("button")).toBeNull();
    expect(
      empty.container.querySelector<HTMLElement>('[data-slot="picker-static-value"]')?.textContent,
    ).toBe("USDC");

    fireEvent.click(
      empty.container.querySelector<HTMLElement>('[data-slot="picker-static"]') ?? document.body,
    );
    expect(empty.queryByRole("dialog")).toBeNull();
    expectNoSheet();
  });

  test("the inline presentation collapses a single option to the static value", () => {
    const view = renderDom(<PickerHarness items={makeOptions(1)} presentation="inline" />);

    expect(view.queryByRole("radiogroup")).toBeNull();
    expect(view.container.querySelector('[data-slot="picker-static"]')).not.toBeNull();
    expectNoSheet();
  });

  test("the inline presentation opens the card sheet for multiple options", () => {
    const view = renderDom(<PickerHarness items={makeOptions(3)} presentation="inline" />);

    expect(view.container.querySelector('[data-slot="segmented"]')).toBeNull();
    const sheet = openSheet(view);

    expect(within(sheet).getAllByRole("radio")).toHaveLength(3);
    expect(sheet.dataset.detent).toBe("medium");
  });

  test("more than the threshold opens the search card sheet", () => {
    const count = PICKER_SEARCH_THRESHOLD + 1;
    const view = renderDom(<PickerHarness items={makeOptions(count)} />);
    const sheet = openSheet(view);

    expect(within(sheet).getByRole("searchbox", { name: "Search Asset" })).toBeDefined();
    expect(within(sheet).getAllByRole("radio")).toHaveLength(count);
    expect(sheet.dataset.detent).toBe("large");
    expect(view.queryByRole("menu")).toBeNull();
  });

  test("the choice and menu presentation values both force a non-search card sheet", () => {
    for (const presentation of ["choice", "menu"] as const) {
      const view = renderDom(
        <PickerHarness
          items={makeOptions(PICKER_SEARCH_THRESHOLD + 1)}
          presentation={presentation}
        />,
      );
      const sheet = openSheet(view);

      expect(within(sheet).queryByRole("searchbox")).toBeNull();
      expect(within(sheet).getAllByRole("radio")).toHaveLength(PICKER_SEARCH_THRESHOLD + 1);
      expect(sheet.dataset.detent).toBe("large");
      expect(view.queryByRole("menu")).toBeNull();
      view.unmount();
    }
  });

  test("an explicit search presentation adds search to a short list", () => {
    const view = renderDom(<PickerHarness items={makeOptions(3)} presentation="search" />);
    const sheet = openSheet(view);

    expect(within(sheet).getByRole("searchbox", { name: "Search Asset" })).toBeDefined();
    expect(sheet.dataset.detent).toBe("large");
  });
});

describe("card rows", () => {
  const SECTIONS: readonly PickerOption[] = [
    { value: "all", label: "All", section: "Category", leading: <span data-testid="dot" /> },
    { value: "macro", label: "Macro", description: "Macro events", section: "Category" },
    { value: "high", label: "High", section: "Impact" },
    { value: "low", label: "Low", section: "Impact", disabled: true },
  ];

  test("renders labelled sections, cards, leading icon, description and disabled card", () => {
    const view = renderDom(<PickerHarness items={SECTIONS} initial="all" />);
    const sheet = openSheet(view);

    expect(within(sheet).getAllByText("Category")).toHaveLength(1);
    expect(within(sheet).getAllByText("Impact")).toHaveLength(1);
    expect(sheet.querySelectorAll('[data-slot="choice-card-section-label"]')).toHaveLength(2);

    const category = within(sheet).getByRole("group", { name: "Category" });
    const impact = within(sheet).getByRole("group", { name: "Impact" });
    expect(category.tagName).toBe("FIELDSET");
    expect(impact.tagName).toBe("FIELDSET");
    expect(within(category).getAllByRole("radio")).toHaveLength(2);
    expect(within(impact).getAllByRole("radio")).toHaveLength(2);

    const all = within(category).getByRole("radio", { name: /^All/ }) as HTMLInputElement;
    expect(all.type).toBe("radio");
    expect(all.checked).toBe(true);
    const allCard = cardFor(all);
    expect(allCard.dataset.selected).toBe("true");
    expect(allCard.className).toContain("outline-2");
    expect(allCard.className).toContain("-outline-offset-2");
    expect(allCard.className).toContain("outline-(--choice-card-border-selected)");
    expect(allCard.className).toContain("bg-(--choice-card-fill-selected)");
    expect(allCard.className).toContain("border-(--choice-card-border-selected)");
    expect(allCard.className).toContain("min-h-(--choice-card-min-h-single)");
    expect(allCard.className).toContain("p-(--choice-card-pad)");
    expect(allCard.className).toContain("gap-(--choice-card-gap)");
    expect(allCard.className).toContain("rounded-(--choice-card-radius)");
    expect(allCard.className).toContain("focus-has");
    expect(allCard.className).toContain("active:bg-(--control-active-bg)");
    expect(allCard.className).toContain("has-[:disabled]:opacity-(--state-disabled-opacity)");
    expect(allCard.querySelector('[data-slot="choice-card-check"]')).toBeNull();
    expect(allCard.querySelector('[data-slot="choice-card-check-slot"]')).toBeNull();
    expect(allCard.querySelector('[data-slot="choice-card-description"]')).toBeNull();

    const macro = within(category).getByRole("radio", { name: /^Macro/ }) as HTMLInputElement;
    const macroCard = cardFor(macro);
    expect(all.name).toBe(macro.name);
    expect(macro.checked).toBe(false);
    expect(macroCard.className).toContain("min-h-(--choice-card-min-h-two)");
    expect(macroCard.className).not.toContain("outline-(--choice-card-border-selected)");
    expect(macroCard.className).not.toContain("bg-(--choice-card-fill-selected)");
    expect(macroCard.querySelector('[data-slot="choice-card-check"]')).toBeNull();
    const description = macroCard.querySelector<HTMLElement>(
      '[data-slot="choice-card-description"]',
    );
    expect(description?.textContent).toBe("Macro events");
    expect(description?.className ?? "").toContain("text-muted-foreground");
    expect(description?.className ?? "").toContain("text-[length:var(--choice-card-desc-size)]");
    const title = macroCard.querySelector<HTMLElement>('[data-slot="choice-card-title"]');
    expect(title?.className ?? "").toContain("text-[length:var(--choice-card-title-size)]");

    const leading = category.querySelector<HTMLElement>('[data-slot="choice-card-leading"]');
    expect(leading?.querySelector('[data-testid="dot"]') ?? null).not.toBeNull();

    const high = within(impact).getByRole("radio", { name: "High" }) as HTMLInputElement;
    expect(high.checked).toBe(false);
    const highCard = cardFor(high);
    expect(highCard.className).toContain("border-(--choice-card-border)");
    expect(highCard.className).toContain("bg-(--choice-card-bg)");

    const low = within(impact).getByRole("radio", { name: "Low" }) as HTMLInputElement;
    expect(low.disabled).toBe(true);
    expect(low.name).toBe(high.name);
    expect(cardFor(low).className).toContain("has-[:disabled]:opacity-(--state-disabled-opacity)");
  });

  test("selects one card, closes and returns focus to the trigger", async () => {
    const view = renderDom(<PickerHarness items={makeOptions(5)} />);
    const trigger = triggerFor(view);
    const sheet = openSheet(view);

    fireEvent.click(within(sheet).getByRole("radio", { name: "Option 2" }));
    await settle();

    expect(view.getByTestId("value").textContent).toBe("v1");
    expect(view.queryByRole("dialog")).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
    expectNoSheet();
  });

  test("a disabled card keeps the sheet and the value", () => {
    const view = renderDom(<PickerHarness items={SECTIONS} initial="all" />);
    const sheet = openSheet(view);

    fireEvent.click(within(sheet).getByRole("radio", { name: "Low" }));

    expect(view.getByTestId("value").textContent).toBe("all");
    expect(view.getByRole("dialog", { name: "Asset" })).toBe(sheet);
  });

  test("offers an explicit none card that clears the value", async () => {
    const view = renderDom(<PickerHarness items={makeOptions(3)} noneLabel="Never" />);
    const sheet = openSheet(view);

    expect(within(sheet).getAllByRole("radio")).toHaveLength(4);
    fireEvent.click(within(sheet).getByRole("radio", { name: "Never" }));
    await settle();

    expect(view.getByTestId("value").textContent).toBe("");
    expect(view.queryByRole("dialog")).toBeNull();
    expect(triggerFor(view).getAttribute("aria-label")).toBe("Asset: Never");
  });

  test("closes on Escape and the backdrop without a header Close button", async () => {
    const view = renderDom(<PickerHarness />);
    const trigger = triggerFor(view);
    const sheet = openSheet(view);
    expect(within(sheet).queryByRole("button", { name: "Close" })).toBeNull();
    expect(sheet.querySelector('[data-slot="sheet-header-close"]')).toBeNull();

    fireEvent.keyDown(document.activeElement ?? sheet, { key: "Escape" });
    await settle();

    expect(view.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);

    openSheet(view);
    fireEvent.click(
      document.querySelector<HTMLElement>("[data-overlay-backdrop]") ?? document.body,
    );
    await settle();

    expect(view.queryByRole("dialog")).toBeNull();
  });
});

describe("card search", () => {
  const ITEMS: readonly PickerOption[] = [
    ...makeOptions(PICKER_SEARCH_THRESHOLD + 1),
    { value: "usdc", label: "USDC", description: "Stablecoin" },
  ];

  test("filters and clears the card list inside the sheet", () => {
    const view = renderDom(<PickerHarness items={ITEMS} />);
    const sheet = openSheet(view);
    const search = within(sheet).getByRole("searchbox", { name: "Search Asset" });

    expect(within(sheet).getAllByRole("radio")).toHaveLength(ITEMS.length);

    fireEvent.input(search, { target: { value: "usdc" } });
    expect(within(sheet).getAllByRole("radio")).toHaveLength(1);
    expect(within(sheet).getByRole("radio", { name: /USDC/ })).toBeDefined();

    fireEvent.click(within(sheet).getByRole("button", { name: "Clear search" }));
    expect(within(sheet).getAllByRole("radio")).toHaveLength(ITEMS.length);

    fireEvent.input(search, { target: { value: "zzz" } });
    expect(within(sheet).getByRole("status").textContent).toBe("No matches");
    expect(within(sheet).queryByRole("radio")).toBeNull();
    expect(view.queryByRole("menu")).toBeNull();
  });
});

describe("card sheet surface", () => {
  test("opens one solid bottom sheet with title, handle, no close control and scrolling body", () => {
    const view = renderDom(<PickerHarness />);
    const sheet = openSheet(view);

    expect(sheet.dataset.presentation).toBe("sheet");
    expect(sheet.dataset.detent).toBe("medium");
    expect(sheet.dataset.role).toBe("overlay");
    expect(sheet.dataset.light).toBe("true");
    expect("material" in sheet.dataset).toBe(false);
    expect("glass" in sheet.dataset).toBe(false);
    expect(sheet.querySelector("[data-sheet-drag-handle]")).not.toBeNull();
    expect(sheet.querySelector("[data-sheet-header] h2")?.textContent).toBe("Asset");
    expect(within(sheet).queryByRole("button", { name: "Close" })).toBeNull();
    expect(sheet.querySelector('[data-slot="sheet-header-close"]')).toBeNull();
    const body = sheet.querySelector<HTMLElement>("[data-sheet-body]");
    expect(body?.className ?? "").toContain("overflow-y-auto");
    expect(body?.querySelector('[role="radiogroup"]') ?? null).not.toBeNull();
    expect(document.querySelectorAll("[data-overlay-backdrop]")).toHaveLength(1);
    expect(sheet.closest("#overlay-root")).not.toBeNull();
    expect(view.container.contains(sheet)).toBe(false);
    expect(view.queryByRole("menu")).toBeNull();
  });

  test("uses the large detent for long lists and search sheets", () => {
    const long = renderDom(<PickerHarness items={makeOptions(7)} />);
    const longSheet = openSheet(long);
    expect(longSheet.dataset.detent).toBe("large");
    long.unmount();

    const search = renderDom(<PickerHarness items={makeOptions(3)} presentation="search" />);
    const searchSheet = openSheet(search);
    expect(searchSheet.dataset.detent).toBe("large");
  });

  test("names the sheet without renaming the trigger", () => {
    const view = renderDom(<PickerHarness title="Choose an asset" />);

    const sheet = openSheet(view);

    expect(view.getByRole("dialog", { name: "Choose an asset" })).toBe(sheet);
    expect(triggerFor(view).getAttribute("aria-label")).toBe("Asset: Option 1");
    expect(within(sheet).getByRole("radiogroup", { name: "Asset" })).toBeDefined();
  });

  test("falls back to the label when no title is given", () => {
    const view = renderDom(<PickerHarness />);

    const sheet = openSheet(view);

    expect(view.getByRole("dialog", { name: "Asset" })).toBe(sheet);
  });
});

describe("choice card exports", () => {
  test("exports the reusable card radio and group", () => {
    expect(typeof ChoiceCard).toBe("function");
    expect(typeof ChoiceCardGroup).toBe("function");
  });
});

describe("confirm sheet", () => {
  test("keeps the explicit confirm step under its own sheet id", () => {
    const view = renderDom(
      <PickerConfirmSheet
        label="Size"
        value="v0"
        options={makeOptions(3)}
        onConfirm={() => {}}
        onClose={() => {}}
      />,
    );
    const dialog = view.getByRole("dialog", { name: "Size" });

    expect(dialog.dataset.sheet).toBe("picker-confirm");
    expect(within(dialog).getAllByRole("radio")).toHaveLength(3);
    expect(within(dialog).getByRole("button", { name: "Confirm" })).toBeDefined();
    expect(dialog.querySelector("[data-sheet-drag-handle]")).not.toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Close" })).toBeNull();
    expect(dialog.querySelector('[data-slot="sheet-header-close"]')).toBeNull();
  });
});

describe("desktop and wrapper invariants", () => {
  test("NativeSelect keeps the native element and MobileSelect opens the card sheet", () => {
    const desktop = renderDom(
      <NativeSelect aria-label="Desktop asset">
        <option value="a">A</option>
      </NativeSelect>,
    );
    const select = desktop.getByRole("combobox", { name: "Desktop asset" });
    expect(select.tagName).toBe("SELECT");
    expect(select.dataset.slot).toBe("native-select");
    desktop.unmount();

    const mobile = renderDom(
      <MobileSelect
        label="Asset"
        value="a"
        options={[
          { value: "a", label: "A" },
          { value: "b", label: "B" },
        ]}
        onChange={() => {}}
      />,
    );
    const trigger = triggerFor(mobile);
    expect(trigger.tagName).toBe("BUTTON");
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-label")).toBe("Asset: A");
    expect(document.querySelector("select")).toBeNull();

    const sheet = openSheet(mobile);
    expect(within(sheet).getAllByRole("radio")).toHaveLength(2);
    expect(mobile.queryByRole("menu")).toBeNull();
  });
});
