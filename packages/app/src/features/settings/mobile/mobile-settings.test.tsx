/// <reference types="bun-types" />
import "../../../../test/setup";
import { act, within } from "@testing-library/react";
import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { MemoryRouter, useLocation } from "react-router";

import {
  INTERFACE_GROUPS,
  RESET_ALL_SETTINGS,
  SETTINGS_ALL_SCREENS,
  SETTINGS_ITEMS,
  SETTINGS_SCREENS,
  rangeSpec,
  type SettingsItem,
} from "@/features/settings/settings-schema";
import { MobileChromeProvider, useMobileChrome } from "@/layouts/mobile/mobile-shell";
import { SettingsPage } from "@/pages/settings";
import { flushAppearanceStorage, useAppearanceStore } from "@/stores/use-appearance-store";
import { useAppStore } from "@/stores/use-app-store";
import { useLayoutStore } from "@/stores/use-layout-store";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import { stubModule, type ModuleStubScope } from "../../../../test/isolate";

const formFactorModule = await import("@/lib/form-factor");
const initialLayoutState = useLayoutStore.getState();

type FormFactor = "compact" | "expanded";

let formFactor: FormFactor = "compact";
let formFactorStub: ModuleStubScope | null = null;

function stubFormFactor(value: FormFactor): void {
  formFactorStub?.restore();
  formFactor = value;
  formFactorStub = stubModule(formFactorModule, () => ({ useFormFactor: () => formFactor }));
}

function syncStores(): void {
  flushAppearanceStorage();
  localStorage.clear();
  useAppearanceStore.getState().reset();
  flushAppearanceStorage();
  localStorage.clear();
  useAppStore.setState({ theme: "dark", systemTheme: "dark" });
}

beforeEach(() => {
  syncStores();
  stubFormFactor("compact");
});

afterEach(() => {
  cleanup();
  formFactorStub?.restore();
  formFactorStub = null;
  syncStores();
});

afterAll(() => {
  useLayoutStore.setState(initialLayoutState);
});

function LocationProbe() {
  const location = useLocation();
  return <span data-testid="location">{`${location.pathname}${location.search}`}</span>;
}

function ChromeProbe() {
  const { hidden } = useMobileChrome();
  return <span data-testid="mobile-chrome">{hidden ? "hidden" : "shown"}</span>;
}

function mount(path = "/settings") {
  return renderDom(
    <MemoryRouter initialEntries={[path]}>
      <MobileChromeProvider>
        <SettingsPage />
        <LocationProbe />
        <ChromeProbe />
      </MobileChromeProvider>
    </MemoryRouter>,
  );
}

function navState(view: ReturnType<typeof mount>): string {
  return view.getByTestId("mobile-chrome").textContent ?? "";
}

function screenRow(view: ReturnType<typeof mount>, id: string): HTMLButtonElement {
  const row = view.container.querySelector<HTMLButtonElement>(`[data-screen="${id}"]`);
  if (row === null) throw new Error(`no mobile screen row ${id}`);
  return row;
}

function openScreen(view: ReturnType<typeof mount>, id: string): void {
  fireEvent.click(screenRow(view, id));
}

function rowValue(view: ReturnType<typeof mount>, id: string): string {
  const row =
    view.container.querySelector<HTMLElement>(`[data-row="${id}"]`) ?? screenRow(view, id);
  return row.querySelector('[data-slot="mobile-settings-value"]')?.textContent ?? "";
}

function sliderRow(view: ReturnType<typeof mount>, id: string): HTMLElement {
  const row = view.container.querySelector<HTMLElement>(`[data-row="${id}"]`);
  if (row === null) throw new Error(`no slider row ${id}`);
  return row;
}

function sliderInput(view: ReturnType<typeof mount>, id: string): HTMLInputElement {
  const input = sliderRow(view, id).querySelector<HTMLInputElement>('input[type="range"]');
  if (input === null) throw new Error(`no slider input ${id}`);
  return input;
}

function sliderValue(view: ReturnType<typeof mount>, id: string): string {
  return (
    sliderRow(view, id).querySelector('[data-slot="mobile-settings-slider-value"]')?.textContent ??
    ""
  );
}

function setSlider(view: ReturnType<typeof mount>, id: string, value: number): void {
  const input = sliderInput(view, id);
  const control = input.closest<HTMLElement>("[data-base-ui-slider-control]");
  if (control === null) throw new Error(`no slider control ${id}`);
  control.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 100,
      bottom: 10,
      width: 100,
      height: 10,
      toJSON: () => ({}),
    }) as DOMRect;
  const min = Number(input.min);
  const max = Number(input.max);
  fireEvent.focus(input);
  fireEvent.pointerDown(control, {
    button: 0,
    pointerId: 1,
    pointerType: "mouse",
    clientX: ((value - min) / (max - min)) * 100,
    clientY: 5,
  });
}

interface Beat {
  readonly node: Element;
  readonly keyframes: readonly Keyframe[];
  readonly options: KeyframeAnimationOptions;
}

/** Records the route beats the settings screen plays, without changing them. */
function captureRouteMotion(): { beats: Beat[]; restore: () => void } {
  const beats: Beat[] = [];
  const proto = Element.prototype;
  const original = Reflect.get(proto, "animate") as Element["animate"];

  proto.animate = function (
    this: Element,
    keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: number | KeyframeAnimationOptions,
  ): Animation {
    beats.push({
      node: this,
      keyframes: Array.isArray(keyframes) ? keyframes : [],
      options: typeof options === "object" && options !== null ? options : {},
    });
    return original.call(this, keyframes, options);
  };

  return {
    beats,
    restore: () => {
      Reflect.set(proto, "animate", original);
    },
  };
}

function settingsBeats(beats: readonly Beat[]): Beat[] {
  return beats.filter((beat) => (beat.node as HTMLElement).dataset.slot === "mobile-settings");
}

const settle = async (): Promise<void> => {
  await act(async () => {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  });
};

function stubReducedMotion(): () => void {
  const descriptor = Object.getOwnPropertyDescriptor(window, "matchMedia");
  const media = (query: string): MediaQueryList =>
    ({
      media: query,
      matches: query.includes("prefers-reduced-motion"),
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: media,
  });

  return () => {
    if (descriptor === undefined) Reflect.deleteProperty(window, "matchMedia");
    else Object.defineProperty(window, "matchMedia", descriptor);
  };
}

describe("mobile settings", () => {
  test("root lists the two decision screens with current values and the reset footer", () => {
    const view = mount();

    expect(view.getByRole("heading", { name: "Settings" })).toBeDefined();
    const rows = view.container.querySelectorAll('[data-slot="mobile-settings-row"]');
    expect(rows).toHaveLength(SETTINGS_SCREENS.length);
    expect(rowValue(view, "display")).toBe("Comfortable");
    expect(rowValue(view, "material")).toBe("Liquid");
    expect(view.getByRole("button", { name: "Reset all settings" })).toBeDefined();
    expect(view.container.querySelector('[role="tablist"], [role="tab"]')).toBeNull();
    expect(view.container.querySelector('[data-slot="segmented"]')).toBeNull();
    const page = view.container.querySelector('[data-slot="mobile-settings"]');
    expect(page?.className).not.toContain("bg-");
    expect(page?.className).not.toContain("backdrop-blur");
    expect(view.getByTestId("mobile-chrome").textContent).toBe("shown");
  });

  test("root layers a plain title over the theme selector, one group card and a destructive row", () => {
    const view = mount();
    const root = view.container.querySelector<HTMLElement>('[data-slot="mobile-settings-root"]');
    if (root === null) throw new Error("no mobile settings root");

    expect(root.className).not.toContain("bg-");

    const [title, theme, group, reset] = Array.from(root.children) as HTMLElement[];
    expect(title?.tagName).toBe("H1");
    expect(title?.textContent).toBe("Settings");
    expect(title?.className).toContain("text-(length:--text-title-lg)");
    expect(title?.className).not.toContain("bg-");

    expect(theme?.dataset.slot).toBe("mobile-theme-selector");
    expect(group?.tagName).toBe("UL");
    expect(group?.classList.contains("bg-(--surface-base)")).toBe(true);

    expect(reset?.tagName).toBe("BUTTON");
    expect(reset?.dataset.slot).toBe("mobile-settings-reset-all");
    expect(reset?.className).toContain("text-left");
    expect(reset?.className).toContain("text-semantic-danger-text");
    expect(reset?.className).not.toContain("bg-(--surface-base)");

    const cards = Array.from(
      view.container.querySelectorAll<HTMLElement>('[data-slot="mobile-settings"] *'),
    ).filter((element) => element.classList.contains("bg-(--surface-base)"));
    expect(cards).toHaveLength(2);
    expect(cards).toContain(group);
    const systemCard = view.container.querySelector<HTMLElement>('[data-theme-card="system"]');
    if (systemCard === null) throw new Error("no system theme row");
    expect(cards).toContain(systemCard);
  });

  test("a root row pushes its screen and back returns to the list", () => {
    const view = mount();

    openScreen(view, "display");

    expect(view.getByTestId("location").textContent).toBe("/settings?screen=display");
    expect(view.getByRole("heading", { name: "Display" })).toBeDefined();
    expect(view.container.querySelector('[data-slot="mobile-settings-root"]')).toBeNull();

    fireEvent.click(view.getByRole("button", { name: "Back to settings" }));

    expect(view.getByTestId("location").textContent).toBe("/settings");
    expect(view.container.querySelector('[data-slot="mobile-settings-root"]')).not.toBeNull();
    expect(view.container.querySelector('[data-slot="mobile-settings-screen"]')).toBeNull();
  });

  test("a push and its pop share one symmetric route beat", () => {
    const motion = captureRouteMotion();
    try {
      const view = mount();

      expect(settingsBeats(motion.beats)).toHaveLength(0);

      openScreen(view, "display");

      const pushed = settingsBeats(motion.beats);
      expect(pushed).toHaveLength(1);
      const push = pushed[0];
      if (push === undefined) throw new Error("no push beat");
      expect(push.keyframes[0]?.opacity).toBe(0.4);
      expect(push.keyframes[0]?.transform).toBe("translateX(1.5rem)");
      expect(push.keyframes[1]).toEqual({ opacity: 1, transform: "none" });
      expect(typeof push.options.duration).toBe("number");

      fireEvent.click(view.getByRole("button", { name: "Back to settings" }));

      const pop = settingsBeats(motion.beats)[1];
      if (pop === undefined) throw new Error("no pop beat");
      expect(pop.keyframes[0]?.transform).toBe("translateX(-1.5rem)");
      expect(pop.keyframes[1]).toEqual({ opacity: 1, transform: "none" });
      expect(pop.options.duration).toBe(push.options.duration);
      expect(pop.options.easing).toBe(push.options.easing);
    } finally {
      motion.restore();
    }
  });

  test("reduced motion swaps the travel for a short crossfade", () => {
    const restoreMedia = stubReducedMotion();
    const motion = captureRouteMotion();
    try {
      const view = mount();

      openScreen(view, "display");

      const beat = settingsBeats(motion.beats)[0];
      if (beat === undefined) throw new Error("no route beat");
      expect(beat.keyframes).toHaveLength(2);
      expect(beat.keyframes[0]?.transform).toBeUndefined();
      expect(beat.keyframes[1]).toEqual({ opacity: 1 });
      expect(beat.options.duration).toBe(120);
    } finally {
      motion.restore();
      restoreMedia();
    }
  });

  test("keeps the floating nav visible through pushed screens", () => {
    const view = mount();
    expect(navState(view)).toBe("shown");

    openScreen(view, "display");
    expect(navState(view)).toBe("shown");

    fireEvent.click(view.getByRole("button", { name: "Back to settings" }));
    expect(navState(view)).toBe("shown");

    cleanup();

    const deep = mount("/settings?screen=material");
    expect(navState(deep)).toBe("shown");

    fireEvent.click(deep.getByRole("button", { name: "Back to settings" }));
    expect(navState(deep)).toBe("shown");
  });

  test("theme cards write the shared app store instantly", () => {
    const view = mount();

    expect(
      view.container.querySelectorAll('input[type="radio"][name="mobile-theme"]'),
    ).toHaveLength(3);
    expect(view.container.querySelectorAll("[data-preview-tone]")).toHaveLength(2);
    expect(view.container.querySelectorAll('[data-theme-card="system"]')).toHaveLength(1);

    fireEvent.click(view.getByRole("radio", { name: "Light", hidden: true }));

    expect(useAppStore.getState().theme).toBe("light");
    expect(view.container.querySelector<HTMLInputElement>('input[value="light"]')?.checked).toBe(
      true,
    );
    const selected = view.container.querySelector<HTMLElement>('[data-theme-card="light"]');
    expect(selected?.className).toContain("outline-2");
    expect(selected?.className).toContain("bg-(--selected-fill)");
    expect(selected?.querySelector("svg")).toBeNull();
    expect(
      selected?.closest("label")?.querySelector<HTMLElement>('[data-slot="mobile-theme-label"]')
        ?.className,
    ).toContain("font-semibold");

    fireEvent.click(view.container.querySelector<HTMLInputElement>('input[value="system"]')!);

    const indicator = view.container.querySelector<HTMLElement>(
      '[data-slot="mobile-theme-system-indicator"]',
    );
    expect(indicator?.querySelector("svg")).toBeNull();
    expect(indicator?.querySelector('[data-slot="mobile-theme-system-dot"]')).not.toBeNull();
  });

  test("display controls edit inline and leave market colors to its field trigger", () => {
    const view = mount("/settings?screen=display");

    for (const id of ["density", "ui-scale", "radius"]) {
      const row = view.container.querySelector<HTMLElement>(`[data-row="${id}"]`);
      if (row === null) throw new Error(`no inline row ${id}`);
      fireEvent.click(row);
      expect(view.queryByRole("dialog")).toBeNull();
      expect(document.querySelector('[data-sheet="settings-picker"]')).toBeNull();
      expect(row.querySelector('[aria-haspopup="dialog"]')).toBeNull();
    }

    expect(view.getByRole("radiogroup", { name: "Density" })).toBeDefined();
    expect(view.getByRole("radiogroup", { name: "Corners" })).toBeDefined();
    expect(view.getByRole("slider", { name: "Text size" })).toBeDefined();
    expect(view.queryByRole("radiogroup", { name: "Market colors" })).toBeNull();
    const marketRow = view.container.querySelector<HTMLElement>('[data-row="market-colors"]');
    expect(marketRow?.dataset.inline).toBe("menu");
    expect(marketRow?.querySelectorAll('input[type="radio"]')).toHaveLength(0);
    expect(marketRow?.querySelector('[data-slot="mobile-settings-label"]')?.textContent).toBe(
      "Market colors",
    );
    expect(marketRow?.querySelector('[data-slot="mobile-settings-option"]')).toBeNull();
    expect(marketRow?.querySelector('[data-slot="mobile-settings-radio-indicator"]')).toBeNull();
    expect(view.container.querySelector("svg.lucide-chevrons-up-down")).toBeNull();
    expect(navState(view)).toBe("shown");
  });

  test("market colors is a full-width field whose card sheet holds three two-dot palettes", async () => {
    const view = mount("/settings?screen=display");
    const row = view.container.querySelector<HTMLElement>('[data-row="market-colors"]');
    if (row === null) throw new Error("no market colors row");

    expect(row.dataset.inline).toBe("menu");
    expect(row.querySelector('input[type="radio"]')).toBeNull();
    expect(view.queryByRole("radiogroup", { name: "Market colors" })).toBeNull();

    const hint = row.querySelector<HTMLElement>('[data-slot="mobile-settings-hint"]');
    expect(hint?.textContent).toBe("Gain and loss palette.");

    const trigger = within(row).getByRole("button", { name: "Market colors: Default" });
    expect(trigger.dataset.slot).toBe("picker-trigger");
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.getAttribute("aria-describedby")).toBe(hint?.id ?? null);
    expect(trigger.className).toContain("w-full");

    fireEvent.click(trigger);

    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const sheet = view.getByRole("dialog", { name: "Market colors" });
    expect(sheet.dataset.presentation).toBe("sheet");
    expect(sheet.querySelector("[data-sheet-drag-handle]")).not.toBeNull();
    expect(view.queryByRole("menu")).toBeNull();

    const group = within(sheet).getByRole("radiogroup", { name: "Market colors" });
    const options = within(group).getAllByRole("radio") as HTMLInputElement[];
    expect(options.map((option) => option.closest("label")?.textContent)).toEqual([
      "Default",
      "Swapped",
      "Colorblind",
    ]);

    const swatches: Record<string, readonly [string, string]> = {
      default: ["bg-(--market-up)", "bg-(--market-down)"],
      swapped: ["bg-(--market-down)", "bg-(--market-up)"],
      colorblind: ["bg-(--market-cb-up)", "bg-(--market-cb-down)"],
    };
    for (const option of options) {
      const card = option.closest<HTMLElement>('[data-slot="choice-card"]');
      const swatch = card?.querySelector<HTMLElement>(
        '[data-slot="choice-card-leading"] [data-slot="mobile-settings-swatch"]',
      );
      const dots = Array.from(swatch?.children ?? []) as HTMLElement[];
      const expected = swatches[option.value];
      if (expected === undefined) throw new Error(`no swatch tokens for ${option.value}`);
      expect(dots).toHaveLength(2);
      expect(dots[0]?.className).toContain(expected[0]);
      expect(dots[1]?.className).toContain(expected[1]);
    }

    const selected = within(group).getByRole("radio", { name: "Default" }) as HTMLInputElement;
    expect(selected.checked).toBe(true);
    const selectedCard = selected.closest<HTMLElement>('[data-slot="choice-card"]');
    expect(selectedCard?.dataset.selected).toBe("true");
    expect(selectedCard?.className).toContain("border-(--choice-card-border-selected)");
    expect(selectedCard?.className).toContain("bg-(--choice-card-fill-selected)");
    expect(selectedCard?.querySelector('[data-slot="choice-card-check"]')).toBeNull();

    const swapped = within(group).getByRole("radio", { name: "Swapped" }) as HTMLInputElement;
    expect(swapped.checked).toBe(false);
    expect(
      swapped.closest<HTMLElement>('[data-slot="choice-card"]')?.dataset.selected,
    ).toBeUndefined();

    fireEvent.click(swapped);
    await settle();

    expect(useAppearanceStore.getState().marketColors).toBe("swapped");
    expect(document.documentElement.dataset.marketColors).toBe("swapped");
    expect(view.queryByRole("dialog") === null).toBe(true);
    expect(within(row).getByRole("button", { name: "Market colors: Swapped" })).toBe(trigger);

    fireEvent.click(trigger);
    const reopened = view.getByRole("dialog", { name: "Market colors" });
    const current = within(reopened).getByRole("radio", { name: "Swapped" }) as HTMLInputElement;
    expect(current.checked).toBe(true);
    fireEvent.click(within(reopened).getByRole("radio", { name: "Colorblind" }));
    await settle();

    expect(useAppearanceStore.getState().marketColors).toBe("colorblind");
    expect(document.documentElement.dataset.marketColors).toBe("colorblind");
    expect(within(row).getByRole("button", { name: "Market colors: Colorblind" })).toBe(trigger);
  });

  test("density, corners and text size commit on selection with no Save or Done step", () => {
    const view = mount("/settings?screen=display");

    fireEvent.click(view.getByRole("radio", { name: "Spacious" }));
    expect(useAppearanceStore.getState().density).toBe("spacious");

    fireEvent.click(view.getByRole("radio", { name: "Round" }));
    expect(useAppearanceStore.getState().radius).toBe("round");

    const slider = view.getByRole("slider", { name: "Text size" }) as HTMLInputElement;
    expect(slider.min).toBe("0");
    expect(slider.max).toBe("3");
    expect(slider.step).toBe("1");
    expect(slider.getAttribute("aria-valuetext")).toBe("Default");

    /* The thumb input is not a user reason, so the commit comes from the control's gesture. */
    setSlider(view, "ui-scale", 2);

    expect(useAppearanceStore.getState().uiScale).toBe("large");
    expect(slider.getAttribute("aria-valuetext")).toBe("Large");

    const ticks = [
      ...view.container.querySelectorAll<HTMLElement>('[data-slot="mobile-settings-tick"]'),
    ];
    expect(ticks.map((tick) => tick.textContent)).toEqual(["Small", "Default", "Large", "XL"]);
    expect(ticks[0]?.className).toContain("text-(length:--text-body)");
    expect(view.queryByRole("dialog")).toBeNull();
  });

  test("every pushed screen keeps one grouped section, a back control and at most seven rows", () => {
    for (const screen of SETTINGS_ALL_SCREENS) {
      const view = mount(`/settings?screen=${screen.id}`);

      expect(view.container.querySelector('[data-slot="mobile-settings-screen"]')).not.toBeNull();
      expect(view.getByRole("button", { name: "Back to settings" })).toBeDefined();

      const rows = view.container.querySelectorAll('[data-slot="mobile-settings-row"]');
      const sliders = view.container.querySelectorAll('[data-slot="mobile-settings-slider"]');
      const choiceRows = screen.group.items.filter((item) => item.type !== "slider");
      const sliderItems = screen.group.items.filter((item) => item.type === "slider");
      expect(rows).toHaveLength(choiceRows.length);
      expect(sliders).toHaveLength(sliderItems.length);
      expect(rows.length + sliders.length).toBeLessThanOrEqual(7);
      for (const row of rows) {
        expect(
          row.querySelector(
            '[data-slot="mobile-settings-label"], [data-slot="mobile-settings-value"]',
          ),
        ).not.toBeNull();
      }
      for (const slider of sliders) {
        expect(slider.querySelector('[data-slot="mobile-settings-slider-value"]')).not.toBeNull();
      }

      const section = view.container.querySelector<HTMLElement>(
        '[data-slot="mobile-settings-screen"] > section',
      );
      const card = section?.querySelector<HTMLElement>("div");
      const footer = section?.querySelector<HTMLElement>('[data-slot="mobile-settings-footer"]');
      expect(view.getByRole("heading", { name: screen.label })).toBeDefined();
      expect(card?.className).toContain("bg-(--surface-base)");
      expect(card?.className).not.toContain("backdrop-blur");
      expect(card?.className).not.toContain("shadow");
      expect(footer?.textContent).toBe(screen.group.footer);
      expect(card?.contains(footer ?? null)).toBe(false);
      expect(view.container.querySelector('[role="tablist"], [role="tab"]')).toBeNull();

      cleanup();
    }
  });

  test("display reset hides at defaults and asks for confirmation before restoring the group", () => {
    const view = mount("/settings?screen=display");

    expect(view.container.querySelector('[data-slot="mobile-settings-reset"]')).toBeNull();

    fireEvent.click(view.getByRole("radio", { name: "Spacious" }));
    expect(useAppearanceStore.getState().density).toBe("spacious");

    const screenRoot = view.container.querySelector<HTMLElement>(
      '[data-slot="mobile-settings-screen"]',
    );
    const reset = view.container.querySelector<HTMLElement>('[data-slot="mobile-settings-reset"]');
    if (screenRoot === null || reset === null) throw new Error("no display reset row");
    expect(screenRoot.lastElementChild?.contains(reset)).toBe(true);
    expect(reset.className).toContain("text-semantic-danger-text");
    expect(reset.textContent).toBe("Reset display");

    fireEvent.click(reset);
    expect(view.getByRole("dialog", { name: "Reset display?" })).toBeDefined();
    expect(useAppearanceStore.getState().density).toBe("spacious");

    fireEvent.click(view.getByRole("button", { name: "Cancel" }));
    expect(useAppearanceStore.getState().density).toBe("spacious");
    expect(view.queryByRole("dialog", { name: "Reset display?" })).toBeNull();

    fireEvent.click(reset);
    const confirm = view
      .getByRole("dialog", { name: "Reset display?" })
      .querySelector<HTMLElement>('[data-slot="mobile-settings-confirm-action"]');
    if (confirm === null) throw new Error("no display confirm action");
    fireEvent.click(confirm);

    expect(useAppearanceStore.getState().density).toBe("comfortable");
    expect(useAppearanceStore.getState().uiScale).toBe("default");
    expect(useAppearanceStore.getState().radius).toBe("default");
    expect(useAppearanceStore.getState().marketColors).toBe("default");
    expect(view.container.querySelector('[data-slot="mobile-settings-reset"]')).toBeNull();
  });

  test("the material preset is one full-width field whose card sheet holds the five presets", async () => {
    const view = mount("/settings?screen=material");
    const row = view.container.querySelector<HTMLElement>('[data-row="material-preset"]');
    if (row === null) throw new Error("no material preset row");

    expect(row.dataset.inline).toBe("menu");
    expect(row.querySelector('input[type="radio"]')).toBeNull();
    expect(view.container.querySelector("select")).toBeNull();
    expect(view.container.querySelector("[data-material-sample]")).toBeNull();

    const trigger = within(row).getByRole("button", { name: "Material preset: Liquid" });
    expect(trigger.dataset.slot).toBe("picker-trigger");
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.getAttribute("aria-describedby")).toBe(
      row.querySelector<HTMLElement>('[data-slot="mobile-settings-hint"]')?.id ?? null,
    );
    expect(trigger.className).toContain("w-full");

    fireEvent.click(trigger);

    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const sheet = view.getByRole("dialog", { name: "Material preset" });
    expect(sheet.dataset.presentation).toBe("sheet");
    expect(sheet.querySelector("[data-sheet-drag-handle]")).not.toBeNull();
    expect(view.queryByRole("menu")).toBeNull();

    const group = within(sheet).getByRole("radiogroup", { name: "Material preset" });
    const options = within(group).getAllByRole("radio");
    expect(options.map((option) => option.closest("label")?.textContent)).toEqual([
      "Clear",
      "Frosted",
      "Liquid",
      "Satin",
      "Smoked",
    ]);
    const selected = within(group).getByRole("radio", { name: "Liquid" }) as HTMLInputElement;
    expect(selected.checked).toBe(true);
    const selectedCard = selected.closest<HTMLElement>('[data-slot="choice-card"]');
    expect(selectedCard?.dataset.selected).toBe("true");
    expect(selectedCard?.className).toContain("border-(--choice-card-border-selected)");
    expect(selectedCard?.className).toContain("bg-(--choice-card-fill-selected)");
    expect(selectedCard?.querySelector('[data-slot="choice-card-check"]')).toBeNull();
    const rest = within(group).getByRole("radio", { name: "Frosted" }) as HTMLInputElement;
    expect(rest.checked).toBe(false);
    expect(
      rest.closest<HTMLElement>('[data-slot="choice-card"]')?.dataset.selected,
    ).toBeUndefined();

    fireEvent.click(rest);
    await settle();

    expect(useAppearanceStore.getState().materialPreset).toBe("frosted");
    expect(view.queryByRole("dialog") === null).toBe(true);
    expect(view.container.querySelector("select")).toBeNull();
    expect(within(row).getByRole("button", { name: "Material preset: Frosted" })).toBe(trigger);
  });

  test("material links to three focused slider screens and back returns to material", () => {
    const view = mount("/settings?screen=material");
    const links = [
      ["open-material-surface", "material-surface"],
      ["open-material-optics", "material-optics"],
      ["open-lighting", "lighting"],
    ] as const;

    for (const [id, target] of links) {
      const row = view.container.querySelector<HTMLElement>(`[data-row="${id}"]`);
      expect(row?.dataset.screen).toBe(target);
    }
    expect(view.container.querySelectorAll('[data-slot="mobile-settings-row"]')).toHaveLength(5);

    fireEvent.click(
      view.container.querySelector<HTMLElement>('[data-row="open-material-surface"]')!,
    );

    expect(view.getByTestId("location").textContent).toBe("/settings?screen=material-surface");
    expect(view.getByRole("heading", { name: "Material surface" })).toBeDefined();
    expect(view.container.querySelectorAll('[data-slot="mobile-settings-slider"]')).toHaveLength(5);

    fireEvent.click(view.getByRole("button", { name: "Back to settings" }));

    expect(view.getByTestId("location").textContent).toBe("/settings?screen=material");
    expect(view.getByRole("heading", { name: "Material" })).toBeDefined();
  });

  test("surface sliders show preset values with units and write the shared store", () => {
    const view = mount("/settings?screen=material-surface");
    expect(view.getByRole("heading", { name: "Material surface" })).toBeDefined();
    expect(view.container.querySelectorAll('[data-slot="mobile-settings-slider"]')).toHaveLength(5);

    const alpha = sliderInput(view, "material-alpha");
    expect(alpha.min).toBe("0.1");
    expect(alpha.max).toBe("1.2");
    expect(alpha.step).toBe("0.01");
    expect(alpha.value).toBe("0.32");
    expect(sliderValue(view, "material-alpha")).toBe("0.32");

    expect(sliderInput(view, "material-blur").step).toBe("1");
    expect(sliderValue(view, "material-blur")).toBe("18px");
    expect(sliderValue(view, "material-saturation")).toBe("1.06×");
    expect(sliderValue(view, "material-tint")).toBe("0.10");
    expect(sliderValue(view, "material-scrim")).toBe("1.00");

    setSlider(view, "material-alpha", 0.75);

    expect(useAppearanceStore.getState().materialAlpha).toBe(0.75);
    expect(sliderValue(view, "material-alpha")).toBe("0.75");
    expect(alpha.getAttribute("aria-valuetext")).toBe("0.75");

    setSlider(view, "material-blur", 28);

    expect(useAppearanceStore.getState().materialBlur).toBe(28);
    expect(sliderValue(view, "material-blur")).toBe("28px");
  });

  test("optics and lighting deep links expose every remaining slider", () => {
    const optics = mount("/settings?screen=material-optics");
    expect(optics.getByRole("heading", { name: "Material optics" })).toBeDefined();
    expect(optics.container.querySelectorAll('[data-slot="mobile-settings-slider"]')).toHaveLength(
      4,
    );
    expect(sliderValue(optics, "material-specular")).toBe("1.00");
    expect(sliderValue(optics, "material-refraction")).toBe("0.20");
    expect(sliderValue(optics, "material-edge")).toBe("1.00");
    expect(sliderValue(optics, "material-sheen")).toBe("1.00");

    setSlider(optics, "material-sheen", 1.35);

    expect(useAppearanceStore.getState().materialSheen).toBe(1.35);
    expect(sliderValue(optics, "material-sheen")).toBe("1.35");

    cleanup();

    const lighting = mount("/settings?screen=lighting");
    expect(lighting.getByRole("heading", { name: "Lighting" })).toBeDefined();
    expect(
      lighting.container.querySelectorAll('[data-slot="mobile-settings-slider"]'),
    ).toHaveLength(4);
    expect(sliderInput(lighting, "sun-azimuth").step).toBe("1");
    expect(sliderValue(lighting, "sun-azimuth")).toBe("348°");
    expect(sliderValue(lighting, "sun-elevation")).toBe("34°");
    expect(sliderValue(lighting, "ambient-intensity")).toBe("0.55");
    expect(sliderValue(lighting, "light-noise")).toBe("1.00");

    setSlider(lighting, "sun-azimuth", 120);

    expect(useAppearanceStore.getState().sunAzimuth).toBe(120);
    expect(sliderValue(lighting, "sun-azimuth")).toBe("120°");
  });

  test("each slider screen reset restores only its group and stays last", () => {
    const view = mount("/settings?screen=material-surface");
    setSlider(view, "material-alpha", 0.9);
    act(() => {
      useAppearanceStore.getState().update({ materialSheen: 1.4, sunAzimuth: 120 });
    });

    const screenRoot = view.container.querySelector<HTMLElement>(
      '[data-slot="mobile-settings-screen"]',
    );
    const surfaceReset = view.container.querySelector<HTMLElement>(
      '[data-slot="mobile-settings-reset"]',
    );
    if (screenRoot === null || surfaceReset === null) throw new Error("no surface reset row");
    expect(surfaceReset.textContent).toBe("Reset surface");
    expect(screenRoot.lastElementChild?.contains(surfaceReset)).toBe(true);

    fireEvent.click(surfaceReset);

    expect(useAppearanceStore.getState().materialAlpha).toBe(0.32);
    expect(sliderValue(view, "material-alpha")).toBe("0.32");
    expect(useAppearanceStore.getState().materialSheen).toBe(1.4);
    expect(useAppearanceStore.getState().sunAzimuth).toBe(120);
    expect(useAppearanceStore.getState().materialPreset).toBe("liquid");

    cleanup();

    const optics = mount("/settings?screen=material-optics");
    setSlider(optics, "material-sheen", 0.4);
    const opticsReset = optics.container.querySelector<HTMLElement>(
      '[data-slot="mobile-settings-reset"]',
    );
    if (opticsReset === null) throw new Error("no optics reset row");
    expect(opticsReset.textContent).toBe("Reset optics");

    fireEvent.click(opticsReset);

    expect(useAppearanceStore.getState().materialSheen).toBe(1);
    expect(useAppearanceStore.getState().materialAlpha).toBe(0.32);
    expect(useAppearanceStore.getState().sunAzimuth).toBe(120);

    cleanup();

    const lighting = mount("/settings?screen=lighting");
    setSlider(lighting, "sun-azimuth", 200);
    const lightingReset = lighting.container.querySelector<HTMLElement>(
      '[data-slot="mobile-settings-reset"]',
    );
    if (lightingReset === null) throw new Error("no lighting reset row");
    expect(lightingReset.textContent).toBe("Reset lighting");

    fireEvent.click(lightingReset);

    expect(useAppearanceStore.getState().sunAzimuth).toBe(348);
    expect(useAppearanceStore.getState().sunElevation).toBe(34);
    expect(useAppearanceStore.getState().ambientIntensity).toBe(0.55);
    expect(useAppearanceStore.getState().noise).toBe(1);
  });

  test("reset all asks for confirmation before restoring every screen", () => {
    const view = mount();

    act(() => {
      useAppStore.setState({ theme: "light", systemTheme: "light" });
      useAppearanceStore.getState().update({ density: "spacious", lightMotion: "full" });
    });

    fireEvent.click(view.getByRole("button", { name: "Reset all settings" }));
    expect(view.getByRole("dialog", { name: "Reset all settings?" })).toBeDefined();

    fireEvent.click(view.getByRole("button", { name: "Cancel" }));
    expect(useAppStore.getState().theme).toBe("light");
    expect(useAppearanceStore.getState().density).toBe("spacious");

    fireEvent.click(view.getByRole("button", { name: "Reset all settings" }));
    fireEvent.click(view.getByRole("button", { name: "Reset everything" }));

    expect(useAppStore.getState().theme).toBe("system");
    expect(useAppearanceStore.getState().density).toBe("comfortable");
    expect(useAppearanceStore.getState().lightMotion).toBe("subtle");
    expect(useAppearanceStore.getState().materialPreset).toBe("liquid");
    expect(useAppearanceStore.getState().wallpaper).toEqual({ preset: "none" });
  });

  test("expanded keeps the desktop rail and never mounts the mobile composition", () => {
    stubFormFactor("expanded");
    const view = mount("/settings");

    expect(view.container.querySelector('[data-slot="mobile-settings"]')).toBeNull();
    expect(view.container.querySelector('[data-slot="mobile-settings-row"]')).toBeNull();
    expect(view.container.querySelector('[data-slot="mobile-settings-slider"]')).toBeNull();
    expect(view.container.querySelectorAll('input[type="range"]')).toHaveLength(13);

    const triggers = view.container.querySelectorAll('[data-slot="tabs-trigger"]');
    expect(triggers).toHaveLength(1);
    expect(triggers[0]?.textContent).toBe("Interface");
    expect(view.container.querySelector('[data-slot="interface-settings-header"]')).not.toBeNull();
  });

  test("desktop and mobile groups reference one item row per setting", () => {
    const items: readonly SettingsItem[] = Object.values(SETTINGS_ITEMS);
    const ids = items.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const item of items) {
      if (item.type === "choice") {
        const values = item.options.map((option) => option.value);
        expect(new Set(values).size).toBe(values.length);
      }
      if (item.type === "slider") {
        expect(item.min).toBeLessThan(item.max);
        expect(item.step).toBeGreaterThan(0);
        expect(item.decimals).toBeGreaterThanOrEqual(0);
      }
    }

    const mobileItems: readonly SettingsItem[] = SETTINGS_ALL_SCREENS.flatMap<SettingsItem>(
      (screen) => [...screen.group.items],
    );
    const desktopItems: readonly SettingsItem[] = Object.values(
      INTERFACE_GROUPS,
    ).flatMap<SettingsItem>((group) => [...group.items]);
    for (const item of [...mobileItems, ...desktopItems]) {
      expect(items).toContain(item);
    }

    expect(INTERFACE_GROUPS.layout.items).toContain(SETTINGS_ITEMS.density);
    expect(INTERFACE_GROUPS.layout.items).toContain(SETTINGS_ITEMS.sunAzimuth);
    expect(INTERFACE_GROUPS.lighting.items).toContain(SETTINGS_ITEMS.ambientIntensity);
    expect(INTERFACE_GROUPS.material.items).toContain(SETTINGS_ITEMS.materialAlpha);
    expect(
      SETTINGS_ALL_SCREENS.find((screen) => screen.id === "material-surface")?.group.items,
    ).toContain(SETTINGS_ITEMS.materialBlur);
    expect(
      SETTINGS_ALL_SCREENS.find((screen) => screen.id === "material-optics")?.group.items,
    ).toContain(SETTINGS_ITEMS.materialSheen);
  });

  test("desktop range labels and steps derive from the shared slider rows", () => {
    expect(rangeSpec(SETTINGS_ITEMS.materialBlur)).toEqual({
      label: "Blur",
      hint: "Backdrop blur behind panels and overlays.",
      min: 0,
      max: 32,
      step: 1,
      decimals: 0,
    });
    expect(rangeSpec(SETTINGS_ITEMS.ambientIntensity).label).toBe("Ambient intensity");
    expect(rangeSpec(SETTINGS_ITEMS.noise).label).toBe("Noise");
    expect(SETTINGS_ITEMS.noise.label).toBe("Grain");

    for (const file of ["interface-layout-groups.tsx", "interface-material-groups.tsx"]) {
      const source = readFileSync(new URL(`../components/${file}`, import.meta.url), "utf8");
      expect(source).not.toContain("Comfortable");
      expect(source).not.toContain("Backdrop blur behind panels");
      expect(source).not.toMatch(/step:\s*\d/);
      expect(source).not.toMatch(/decimals:\s*\d/);
    }
  });

  test("reset all runs the shared action and covers the desktop scope", () => {
    const view = mount();

    act(() => {
      useAppStore.setState({ theme: "light", systemTheme: "light" });
      useAppearanceStore.getState().update({
        lightMotion: "full",
        sunAzimuth: 200,
        sunElevation: 60,
        ambientIntensity: 1.2,
        noise: 0.4,
        materialSheen: 1.4,
        materialBlur: 30,
      });
      useLayoutStore.setState({ items: [] });
    });

    fireEvent.click(view.getByRole("button", { name: RESET_ALL_SETTINGS.label }));
    fireEvent.click(view.getByRole("button", { name: "Reset everything" }));

    expect(useAppStore.getState().theme).toBe("system");
    expect(useAppearanceStore.getState().lightMotion).toBe("subtle");
    expect(useAppearanceStore.getState().sunAzimuth).toBe(348);
    expect(useAppearanceStore.getState().sunElevation).toBe(34);
    expect(useAppearanceStore.getState().ambientIntensity).toBe(0.55);
    expect(useAppearanceStore.getState().noise).toBe(1);
    expect(useAppearanceStore.getState().materialSheen).toBe(1);
    expect(useAppearanceStore.getState().materialBlur).toBe(18);
    expect(useLayoutStore.getState().items.length).toBeGreaterThan(0);
  });
});
