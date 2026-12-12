/// <reference types="bun-types" />
import { act } from "@testing-library/react";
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
  fireEvent.input(sliderInput(view, id), { target: { value: String(value) } });
}

describe("mobile settings", () => {
  test("root lists the three decision screens with current values and the reset footer", () => {
    const view = mount();

    expect(view.getByRole("heading", { name: "Settings" })).toBeDefined();
    const rows = view.container.querySelectorAll('[data-slot="mobile-settings-row"]');
    expect(rows).toHaveLength(SETTINGS_SCREENS.length);
    expect(rowValue(view, "appearance")).toBe("Dark");
    expect(rowValue(view, "display")).toBe("Comfortable");
    expect(rowValue(view, "material")).toBe("Liquid");
    expect(view.getByRole("button", { name: "Reset all settings" })).toBeDefined();
    expect(view.container.querySelector('[role="tablist"], [role="tab"]')).toBeNull();
    expect(view.container.querySelector('[data-slot="segmented"]')).toBeNull();
    const page = view.container.querySelector('[data-slot="mobile-settings"]');
    expect(page?.className).toContain("pt-2");
    expect(page?.className).toContain("pb-(--float-inset)");
    expect(page?.className).not.toContain("bg-");
    expect(page?.className).not.toContain("rounded-");
    expect(page?.className).not.toContain("min-h-full");
    expect(page?.className).not.toContain("backdrop-blur");
    expect(page?.className).not.toContain("p-4");
    for (const row of rows) {
      expect(row.className).toContain("min-h-[3.25rem]");
      expect(row.className).toContain("px-[1rem]");
    }
    for (const separator of view.container.querySelectorAll(
      '[data-slot="mobile-settings-separator"]',
    )) {
      expect(separator.className).toContain("mx-[1rem]");
    }
    expect(view.getByTestId("mobile-chrome").textContent).toBe("shown");
  });

  test("root layers a plain title over one group card and a standalone destructive row", () => {
    const view = mount();
    const root = view.container.querySelector<HTMLElement>('[data-slot="mobile-settings-root"]');
    if (root === null) throw new Error("no mobile settings root");

    expect(root.className).toContain("gap-3");
    expect(root.className).not.toContain("bg-");
    expect(root.className).not.toContain("rounded-");
    expect(root.className).not.toContain("min-h");

    const [title, group, reset] = Array.from(root.children) as HTMLElement[];
    expect(title?.tagName).toBe("H1");
    expect(title?.textContent).toBe("Settings");
    expect(title?.className).toContain("text-[1.5rem]");
    expect(title?.className).not.toContain("bg-");

    expect(group?.tagName).toBe("UL");
    expect(group?.classList.contains("bg-(--surface-base)")).toBe(true);
    expect(group?.classList.contains("rounded-panel")).toBe(true);

    expect(reset?.tagName).toBe("BUTTON");
    expect(reset?.dataset.slot).toBe("mobile-settings-reset-all");
    expect(reset?.className).toContain("min-h-[3.25rem]");
    expect(reset?.className).toContain("px-[1rem]");
    expect(reset?.className).toContain("text-left");
    expect(reset?.className).toContain("text-destructive");
    expect(reset?.className).not.toContain("justify-center");
    expect(reset?.className).not.toContain("bg-(--surface-base)");

    const cards = Array.from(
      view.container.querySelectorAll<HTMLElement>('[data-slot="mobile-settings"] *'),
    ).filter((element) => element.classList.contains("bg-(--surface-base)"));
    expect(cards).toHaveLength(1);
    expect(cards[0]).toBe(group);
  });

  test("mobile composition keeps the desktop settings view out and the shell reserves nav space", () => {
    for (const file of [
      "mobile-settings.tsx",
      "mobile-settings-sheet.tsx",
      "mobile-theme-cards.tsx",
      "use-settings-snapshot.ts",
    ]) {
      const source = readFileSync(new URL(`./${file}`, import.meta.url), "utf8");
      expect(source).not.toContain("@/features/settings/components");
    }

    const shell = readFileSync(
      new URL("../../../layouts/main-layout.tsx", import.meta.url),
      "utf8",
    );
    const mobileShell = readFileSync(
      new URL("../../../layouts/mobile/mobile-shell.tsx", import.meta.url),
      "utf8",
    );
    expect(mobileShell).toContain("pb-(--mobile-nav-h)");
    expect(mobileShell).toContain("overflow-y-auto");
    expect(mobileShell).toContain("pb-[env(safe-area-inset-bottom)]");
    expect(shell).toContain("MOBILE_MAIN_CLASS");
    expect(shell).toContain("MOBILE_MAIN_FULLSCREEN_CLASS");
    expect(shell).toContain("className={isMobile ? mobileMainClass : DESKTOP_MAIN_CLASS}");
  });

  test("a root row pushes its screen and back returns to the list", () => {
    const view = mount();

    openScreen(view, "appearance");

    expect(view.getByTestId("location").textContent).toBe("/settings?screen=appearance");
    expect(view.getByRole("heading", { name: "Appearance" })).toBeDefined();
    expect(
      view.container.querySelectorAll('input[type="radio"][name="mobile-theme"]'),
    ).toHaveLength(3);
    expect(view.container.querySelector('[data-slot="mobile-settings-root"]')).toBeNull();

    const cards = view.container.querySelectorAll<HTMLElement>("[data-preview-tone]");
    expect(cards).toHaveLength(3);
    for (const card of cards) {
      expect(card.className).toContain("aspect-[16/10]");
    }
    const themeGrid = view.container.querySelector<HTMLElement>(
      '[data-slot="mobile-settings-theme"]',
    );
    expect(themeGrid?.className).toContain("p-[0.75rem]");
    expect(themeGrid?.className).not.toContain("p-4");

    fireEvent.click(view.getByRole("button", { name: "Back to settings" }));

    expect(view.getByTestId("location").textContent).toBe("/settings");
    expect(view.container.querySelector('[data-slot="mobile-settings-root"]')).not.toBeNull();
    expect(view.container.querySelector('[data-slot="mobile-settings-screen"]')).toBeNull();
  });

  test("pushed screens hide the floating nav until the root returns", () => {
    const view = mount();
    expect(navState(view)).toBe("shown");

    openScreen(view, "display");
    expect(navState(view)).toBe("hidden");

    fireEvent.click(view.getByRole("button", { name: "Back to settings" }));
    expect(navState(view)).toBe("shown");

    cleanup();

    const deep = mount("/settings?screen=material");
    expect(navState(deep)).toBe("hidden");

    fireEvent.click(deep.getByRole("button", { name: "Back to settings" }));
    expect(navState(deep)).toBe("shown");
  });

  test("theme cards write the shared app store instantly", () => {
    const view = mount();
    openScreen(view, "appearance");

    fireEvent.click(view.getByRole("radio", { name: "Light", hidden: true }));

    expect(useAppStore.getState().theme).toBe("light");
    expect(view.container.querySelector<HTMLInputElement>('input[value="light"]')?.checked).toBe(
      true,
    );
    const selected = view.container.querySelector<HTMLElement>('[data-theme-card="light"]');
    expect(selected?.className).toContain("outline-2");
    expect(selected?.querySelector("svg")).not.toBeNull();
  });

  test("a choice row opens a compact radiogroup sheet, applies instantly and closes", () => {
    const view = mount();
    openScreen(view, "display");

    fireEvent.click(view.container.querySelector<HTMLElement>('[data-row="density"]')!);

    const group = view.getByRole("radiogroup", { name: "Density" });
    const options = [...group.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(options).toHaveLength(3);
    expect(group.querySelector('input[type="radio"]:checked')?.closest("label")?.textContent).toBe(
      "Comfortable",
    );
    for (const option of options) {
      const row = option.closest("label")!;
      expect(row.className).toContain("min-h-[3.25rem]");
      expect(row.className).not.toContain("flex-1");
      expect(row.className).not.toContain("justify-between");
    }
    expect(group.querySelectorAll('[data-slot="mobile-settings-option-separator"]')).toHaveLength(
      2,
    );
    expect(navState(view)).toBe("hidden");

    const sheet = view.getByRole("dialog", { name: "Density" });
    expect(sheet.className).toContain("h-fit");
    expect(sheet.className).toContain("max-h-[min(78dvh,30rem)]");
    expect(sheet.className).not.toContain("min-h-dvh");
    expect(sheet.className).not.toContain("max-h-[40dvh]");

    fireEvent.click(view.getByRole("button", { name: "Close" }));
    expect(view.queryByRole("radiogroup", { name: "Density" })).toBeNull();
    expect(navState(view)).toBe("hidden");

    fireEvent.click(view.container.querySelector<HTMLElement>('[data-row="density"]')!);
    fireEvent.click(view.getByRole("radio", { name: "Spacious" }));

    expect(useAppearanceStore.getState().density).toBe("spacious");
    expect(view.queryByRole("radiogroup", { name: "Density" })).toBeNull();
    expect(rowValue(view, "density")).toBe("Spacious");
  });

  test("every pushed screen has one decision group, a back control and at most seven rows", () => {
    for (const screen of SETTINGS_ALL_SCREENS) {
      const view = mount(`/settings?screen=${screen.id}`);

      expect(view.container.querySelector('[data-slot="mobile-settings-screen"]')).not.toBeNull();
      expect(view.getByRole("button", { name: "Back to settings" })).toBeDefined();
      const rows = view.container.querySelectorAll('[data-slot="mobile-settings-row"]');
      const sliders = view.container.querySelectorAll('[data-slot="mobile-settings-slider"]');
      const choiceRows = screen.group.items.filter(
        (item) => item.type === "link" || (item.type === "choice" && item.presentation !== "cards"),
      );
      const sliderItems = screen.group.items.filter((item) => item.type === "slider");
      expect(rows).toHaveLength(choiceRows.length);
      expect(sliders).toHaveLength(sliderItems.length);
      expect(rows.length + sliders.length).toBeLessThanOrEqual(7);
      for (const row of rows) {
        expect(row.className).toContain("min-h-[3.25rem]");
        expect(row.className).toContain("px-[1rem]");
        expect(row.className).not.toContain("min-h-13");
        expect(row.querySelectorAll("svg")).toHaveLength(1);
        expect(row.querySelector('[data-slot="mobile-settings-value"]')).not.toBeNull();
      }
      for (const slider of sliders) {
        expect(slider.className).toContain("min-h-[3.25rem]");
        expect(slider.className).toContain("px-[1rem]");
        expect(slider.className).toContain("min-w-0");
        expect(slider.querySelector('[data-slot="mobile-settings-slider-value"]')).not.toBeNull();
      }
      for (const separator of view.container.querySelectorAll(
        '[data-slot="mobile-settings-separator"]',
      )) {
        expect(separator.className).toContain("mx-[1rem]");
      }
      const groupCard = view.container.querySelector<HTMLElement>(
        '[data-slot="mobile-settings-screen"] > div',
      );
      expect(groupCard?.className).toContain("bg-(--surface-base)");
      expect(groupCard?.className).not.toContain("backdrop-blur");
      const footer = view.container.querySelector<HTMLElement>(
        '[data-slot="mobile-settings-footer"]',
      );
      expect(footer?.className).toContain("text-[0.8125rem]");
      expect(footer?.className).toContain("px-[1rem]");
      expect(view.container.querySelector('[role="tablist"], [role="tab"]')).toBeNull();
      expect(view.container.querySelector('[data-slot="segmented"]')).toBeNull();

      cleanup();
    }
  });

  test("a screen reset is its last row and resets only that screen", () => {
    const view = mount("/settings?screen=display");

    fireEvent.click(view.container.querySelector<HTMLElement>('[data-row="density"]')!);
    fireEvent.click(view.getByRole("radio", { name: "Spacious" }));
    expect(useAppearanceStore.getState().density).toBe("spacious");

    const screenRoot = view.container.querySelector<HTMLElement>(
      '[data-slot="mobile-settings-screen"]',
    );
    const reset = view.container.querySelector<HTMLElement>('[data-slot="mobile-settings-reset"]');
    if (screenRoot === null || reset === null) throw new Error("no display reset row");
    expect(screenRoot.lastElementChild?.contains(reset)).toBe(true);
    expect(reset.className).not.toContain("justify-center");
    expect(reset.className).toContain("text-destructive");
    expect(reset.textContent).toBe("Reset display");

    fireEvent.click(reset);

    expect(useAppearanceStore.getState().density).toBe("comfortable");
    expect(useAppStore.getState().theme).toBe("dark");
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
    expect(alpha.className).not.toContain("h-11");
    expect(alpha.className).toContain("h-(--hit-min)");
    expect(alpha.className).toContain("min-h-(--control-h)");
    expect(alpha.className).toContain("min-w-0");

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
    const view = mount("/settings?screen=appearance");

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
