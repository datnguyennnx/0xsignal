/// <reference types="bun-types" />
import "../../test/setup";
import { afterEach, describe, expect, test } from "bun:test";
import { fireEvent, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { useState } from "react";

import { MobileSelect, NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  PICKER_SEARCH_THRESHOLD,
  Picker,
  type PickerOption,
  type PickerSheetKind,
} from "@/components/ui/picker";

import { cleanup, renderDom } from "../../test/render";

const makeOptions = (count: number): PickerOption[] =>
  Array.from({ length: count }, (_, index) => ({
    value: `v${index}`,
    label: `Option ${index + 1}`,
  }));

interface HarnessProps {
  readonly items: readonly PickerOption[];
  readonly presentation: PickerSheetKind;
  readonly initial?: string;
  readonly noneLabel?: string;
}

function PickerHarness({ items, presentation, initial = "v0", noneLabel }: HarnessProps) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <Picker
        label="Asset"
        value={value}
        options={items}
        onChange={setValue}
        presentation={presentation}
        {...(noneLabel === undefined ? {} : { noneLabel })}
      />
      <output data-testid="value">{value}</output>
    </>
  );
}

function triggerFor(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>('[data-slot="picker-trigger"]');
}

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

type CompactSurface = "static" | "sheet";

interface CompactRow {
  readonly label: string;
  readonly choices: number;
  readonly presentation: PickerSheetKind;
  readonly surface: CompactSurface;
}

const COMPACT_MATRIX: readonly CompactRow[] = [
  { label: "no choices", choices: 0, presentation: "choice", surface: "static" },
  { label: "one choice", choices: 1, presentation: "choice", surface: "static" },
  { label: "two choices", choices: 2, presentation: "inline", surface: "sheet" },
  { label: "four choices", choices: 4, presentation: "inline", surface: "sheet" },
  { label: "five choices", choices: 5, presentation: "menu", surface: "sheet" },
  {
    label: `${PICKER_SEARCH_THRESHOLD} choices`,
    choices: PICKER_SEARCH_THRESHOLD,
    presentation: "menu",
    surface: "sheet",
  },
  {
    label: `${PICKER_SEARCH_THRESHOLD + 1} choices`,
    choices: PICKER_SEARCH_THRESHOLD + 1,
    presentation: "auto",
    surface: "sheet",
  },
];

const RICH_OPTIONS: readonly PickerOption[] = [
  { value: "all", label: "All", section: "Category", leading: <span data-testid="dot" /> },
  { value: "macro", label: "Macro", description: "Macro events", section: "Category" },
  { value: "high", label: "High", section: "Impact" },
  { value: "low", label: "Low", section: "Impact", disabled: true },
];

afterEach(() => {
  cleanup();
  document.querySelector("#overlay-root")?.replaceChildren();
  document.body.style.overflow = "";
});

describe("card-sheet select policy", () => {
  test("mobile picker selects open the card sheet and never an anchored menu or native select", () => {
    const picker = source("../components/ui/picker.tsx");
    expect(picker).toContain("MobileSheet");
    expect(picker).toContain("ChoiceCardGroup");
    expect(picker).toContain('aria-haspopup="dialog"');
    expect(picker).not.toContain("DropdownMenu");
    expect(picker).not.toContain('aria-haspopup="menu"');
    expect(picker).not.toContain('role="menu"');
    expect(picker).not.toContain("menuitemradio");
    expect(picker).not.toContain("<select");
    expect(picker).not.toContain('role="combobox"');
  });
});

describe("compact picker surface", () => {
  for (const row of COMPACT_MATRIX) {
    test(`${row.label} render ${row.surface} with no native select and no anchored menu`, () => {
      const view = renderDom(
        <PickerHarness items={makeOptions(row.choices)} presentation={row.presentation} />,
      );
      const trigger = triggerFor(view.container);

      expect(document.querySelector("select")).toBeNull();
      expect(view.queryByRole("combobox")).toBeNull();
      expect(document.querySelector('[aria-haspopup="menu"]')).toBeNull();

      if (row.surface === "static") {
        expect(trigger).toBeNull();
        expect(view.container.querySelector('[data-slot="picker-static"]')).not.toBeNull();
        expect(view.queryByRole("dialog")).toBeNull();
        expect(view.queryByRole("menu")).toBeNull();
        expect(view.queryByRole("radiogroup")).toBeNull();
        expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();
      }

      if (row.surface === "sheet") {
        expect(trigger).not.toBeNull();
        expect(trigger!.tagName).toBe("BUTTON");
        expect(trigger!.getAttribute("aria-haspopup")).toBe("dialog");
        expect(trigger!.getAttribute("aria-expanded")).toBe("false");
        expect(trigger!.className).toContain("hit-area");
        expect(trigger!.className).toContain("bg-(--option-card-bg)");
        expect(trigger!.className).not.toContain("shadow");
        expect(trigger!.className).not.toContain("border");
        expect(trigger!.className).not.toContain("backdrop");

        fireEvent.click(trigger!);

        const expectsSearch =
          row.presentation === "search" ||
          (row.presentation === "auto" && row.choices > PICKER_SEARCH_THRESHOLD);
        const sheet = view.getByRole("dialog");
        expect(trigger!.getAttribute("aria-expanded")).toBe("true");
        expect(sheet.dataset.presentation).toBe("sheet");
        expect(sheet.dataset.detent).toBe(expectsSearch || row.choices > 6 ? "large" : "medium");
        expect(within(sheet).getByRole("radiogroup", { name: "Asset" })).toBeDefined();
        expect(within(sheet).getAllByRole("radio")).toHaveLength(row.choices);
        expect(within(sheet).queryByRole("menu")).toBeNull();
        expect(within(sheet).queryAllByRole("menuitemradio")).toHaveLength(0);
        expect(document.querySelectorAll("[data-overlay-backdrop]")).toHaveLength(1);
        expect(sheet.closest("#overlay-root")).not.toBeNull();
        expect(sheet.querySelector("[data-sheet-drag-handle]")).not.toBeNull();
        expect(within(sheet).queryByRole("button", { name: "Close" })).toBeNull();
        expect(sheet.querySelector('[data-slot="sheet-header-close"]')).toBeNull();

        if (expectsSearch) {
          expect(within(sheet).getByRole("searchbox", { name: "Search Asset" })).toBeDefined();
        } else {
          expect(within(sheet).queryByRole("searchbox")).toBeNull();
        }
      }

      view.unmount();
    });
  }

  test("the card sheet keeps the selected edge and fill, leading dot, description, section headings and disabled card", () => {
    const view = renderDom(
      <PickerHarness items={RICH_OPTIONS} presentation="menu" initial="all" />,
    );
    fireEvent.click(triggerFor(view.container)!);

    const sheet = view.getByRole("dialog");
    const category = within(sheet).getByRole("group", { name: "Category" });
    const impact = within(sheet).getByRole("group", { name: "Impact" });
    expect(category.tagName).toBe("FIELDSET");
    expect(impact.tagName).toBe("FIELDSET");

    expect(within(sheet).getAllByRole("radio")).toHaveLength(RICH_OPTIONS.length);
    expect(sheet.querySelectorAll('[data-slot="choice-card-section-label"]')).toHaveLength(2);

    const all = within(category).getByRole("radio", { name: /^All/ }) as HTMLInputElement;
    expect(all.checked).toBe(true);
    const allCard = all.closest<HTMLElement>('[data-slot="choice-card"]');
    expect(allCard).not.toBeNull();
    expect(allCard?.className).toContain("border-(--choice-card-border-selected)");
    expect(allCard?.className).toContain("bg-(--choice-card-fill-selected)");
    expect(allCard?.querySelector('[data-slot="choice-card-check"]')).toBeNull();
    expect(
      sheet.querySelector('[data-slot="choice-card-leading"] [data-testid="dot"]'),
    ).not.toBeNull();

    const description = sheet.querySelector<HTMLElement>('[data-slot="choice-card-description"]');
    expect(description?.textContent).toBe("Macro events");
    expect(description?.className ?? "").toContain("text-muted-foreground");

    const low = within(impact).getByRole("radio", { name: "Low" }) as HTMLInputElement;
    expect(low.disabled).toBe(true);
    expect(view.queryByRole("menu")).toBeNull();
  });

  test("a none choice is offered as one more card", () => {
    const view = renderDom(
      <PickerHarness items={makeOptions(5)} presentation="menu" noneLabel="None" />,
    );
    fireEvent.click(triggerFor(view.container)!);

    const sheet = view.getByRole("dialog");
    expect(within(sheet).getAllByRole("radio")).toHaveLength(6);
    expect(within(sheet).getByRole("radio", { name: "None" })).toBeDefined();
    expect(view.queryByRole("menu")).toBeNull();
  });
});

describe("desktop, settings and market invariants", () => {
  test("desktop keeps the native element and the mobile wrapper opens the card sheet without a native select", () => {
    const desktop = renderDom(
      <NativeSelect aria-label="Interval">
        <NativeSelectOption value="1h">1h</NativeSelectOption>
      </NativeSelect>,
    );
    const select = desktop.getByRole("combobox", { name: "Interval" });
    expect(select.tagName).toBe("SELECT");
    expect(select.dataset.slot).toBe("native-select");
    expect(triggerFor(desktop.container)).toBeNull();
    desktop.unmount();

    const mobile = renderDom(
      <MobileSelect
        label="Size asset"
        value="v0"
        options={[
          { value: "v0", label: "Option 1" },
          { value: "v1", label: "Option 2" },
        ]}
        onChange={() => {}}
      />,
    );

    const trigger = triggerFor(mobile.container);
    expect(trigger?.tagName).toBe("BUTTON");
    expect(trigger?.getAttribute("aria-haspopup")).toBe("dialog");
    expect(document.querySelector("select")).toBeNull();

    fireEvent.click(trigger!);
    const sheet = mobile.getByRole("dialog");
    expect(within(sheet).getAllByRole("radio")).toHaveLength(2);
    expect(mobile.queryByRole("menu")).toBeNull();
  });
});
