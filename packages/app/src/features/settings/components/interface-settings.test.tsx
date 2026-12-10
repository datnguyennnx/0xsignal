/// <reference types="bun-types" />
import { act } from "@testing-library/react";
import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import { useAppStore } from "@/stores/use-app-store";
import { flushAppearanceStorage, useAppearanceStore } from "@/stores/use-appearance-store";
import { useLayoutStore } from "@/stores/use-layout-store";
import { DEFAULT_APPEARANCE, DEFAULT_MATERIAL } from "@/lib/appearance";

import { InterfaceSettings } from "./interface-settings";

const readStore = () => useAppearanceStore.getState();

const initialLayoutState = useLayoutStore.getState();

const frame = (): Promise<void> =>
  new Promise((resolve) => {
    requestAnimationFrame(() => {
      resolve();
    });
  });

function syncStore() {
  flushAppearanceStorage();
  localStorage.clear();
  readStore().reset();
  flushAppearanceStorage();
  localStorage.clear();
  useAppStore.setState({ theme: "dark", systemTheme: "dark" });
}

beforeEach(() => {
  syncStore();
});

afterEach(() => {
  cleanup();
  syncStore();
});

afterAll(() => {
  useLayoutStore.setState(initialLayoutState);
});

function mount() {
  return renderDom(<InterfaceSettings />);
}

function classesOf(node: HTMLElement): string[] {
  return node.className.split(/\s+/).filter(Boolean);
}

function groupIds(container: ParentNode): (string | undefined)[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>("[data-settings-group]"),
    (node) => node.dataset.settingsGroup,
  );
}

function sliderInput(view: ReturnType<typeof mount>, label: string): HTMLInputElement {
  const group = view.getByRole("group", { name: label });
  const input = group.querySelector('input[type="range"]');
  if (!(input instanceof HTMLInputElement)) throw new Error(`no range input for ${label}`);
  return input;
}

function setSlider(view: ReturnType<typeof mount>, label: string, value: number): void {
  const input = sliderInput(view, label);
  const control = input.closest<HTMLElement>("[data-base-ui-slider-control]");
  if (control === null) throw new Error(`no slider control for ${label}`);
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

describe("interface settings", () => {
  test("renders theme cards and the light groups without a preview", () => {
    const view = mount();

    expect(view.container.querySelectorAll("[data-theme-card]")).toHaveLength(3);
    for (const name of ["Light", "Dark", "System"]) {
      expect(view.getByRole("radio", { name, hidden: true })).toBeDefined();
    }
    for (const title of ["Theme", "Layout", "Material", "Lighting", "Data"]) {
      expect(view.getByRole("heading", { name: title })).toBeDefined();
    }
    expect(view.container.querySelectorAll("[aria-controls$='-body']")).toHaveLength(0);
    const presets = Array.from(
      view.container.querySelectorAll<HTMLInputElement>(
        '[role="radiogroup"][aria-label="Preset"] input[type="radio"]',
      ),
      (input) => input.value,
    );
    expect(presets).toEqual(["clear", "frosted", "liquid", "satin", "smoked"]);
    expect(view.queryByRole("button", { name: /^Glass/ })).toBeNull();
    expect(view.queryByRole("button", { name: /^Milky/ })).toBeNull();
    expect(view.queryByRole("button", { name: /^Soft/ })).toBeNull();
    const headings = Array.from(
      view.container.querySelectorAll("h1, h2, h3, h4, h5, h6"),
      (heading) => heading.textContent,
    );
    expect(headings).not.toContain("Live preview");
    expect(view.container.querySelectorAll("[data-preview-mode]")).toHaveLength(0);
  });

  test("every group renders expanded and frameless inside the pane", () => {
    const view = mount();
    const groups = Array.from(
      view.container.querySelectorAll<HTMLElement>('[data-slot="settings-group"]'),
    );
    const pane = view.container.querySelector<HTMLElement>('[data-slot="settings-section"]');

    expect(groups).toHaveLength(5);
    expect(pane).not.toBeNull();
    for (const id of ["theme", "layout", "material", "lighting", "data"]) {
      expect(groups.map((group) => group.dataset.settingsGroup)).toContain(id);
    }
    for (const group of groups) {
      expect(group.closest('[data-slot="settings-section"]')).toBe(pane);
      expect(group.hasAttribute("hidden")).toBe(false);
      expect(group.querySelector("button")).toBeNull();
      expect(group.querySelector("[aria-expanded]")).toBeNull();
      expect(group.querySelector('[data-slot="settings-section"]')).toBeNull();
      expect(group.querySelector('[data-role="card"]')).toBeNull();
      expect(group.className).not.toContain("rounded-panel");
      expect(group.className).not.toContain("p-(--settings-pane-pad)");
    }

    expect(view.container.querySelectorAll("[hidden]")).toHaveLength(0);
    expect(view.getByRole("radiogroup", { name: "Density" })).toBeDefined();
    expect(view.getByRole("group", { name: "Fill alpha" })).toBeDefined();
    expect(view.getByRole("group", { name: "Ambient intensity" })).toBeDefined();
    expect(view.getByRole("radiogroup", { name: "Market colors" })).toBeDefined();
  });

  test("the pane owns one card and splits into two independent columns", () => {
    const view = mount();
    const panes = Array.from(
      view.container.querySelectorAll<HTMLElement>('[data-slot="settings-section"]'),
    );
    const grid = view.container.querySelector<HTMLElement>('[data-slot="interface-settings-grid"]');
    if (grid === null) throw new Error("no interface grid");

    expect(panes).toHaveLength(1);
    expect(view.container.querySelectorAll('[data-role="card"]')).toHaveLength(1);

    const pane = panes[0]!;
    expect(pane.querySelector('[data-role="card"]')?.className).toContain("rounded-panel");
    expect(pane.querySelector("[class*='p-(--settings-pane-pad)']")).not.toBeNull();

    expect(classesOf(grid)).toEqual(
      expect.arrayContaining([
        "grid",
        "grid-cols-1",
        "items-start",
        "gap-section",
        "xl:grid-cols-2",
        "xl:gap-x-(--settings-column-gap)",
      ]),
    );
    expect(view.container.innerHTML).not.toMatch(/col-start|row-start|row-span/);

    const columns = Array.from(grid.children).filter(
      (child): child is HTMLElement => child instanceof HTMLElement,
    );
    expect(columns).toHaveLength(2);
    expect(groupIds(columns[0]!)).toEqual(["theme", "layout", "lighting"]);
    expect(groupIds(columns[1]!)).toEqual(["material", "data"]);
    for (const column of columns) {
      expect(classesOf(column)).toEqual(
        expect.arrayContaining(["flex", "flex-col", "gap-section"]),
      );
    }

    for (const group of view.container.querySelectorAll<HTMLElement>("[data-settings-group]")) {
      expect(group.querySelector('[data-role="card"]')).toBeNull();
      expect(group.closest('[data-slot="settings-section"]')).toBe(pane);
    }
  });

  test("the card edge resolves from the card role token, not a border", () => {
    const view = mount();
    const pane = view.container.querySelector<HTMLElement>('[data-slot="settings-section"]');
    const surface = pane?.querySelector<HTMLElement>('[data-role="card"]');

    expect(view.container.querySelectorAll('[data-slot="settings-section"]')).toHaveLength(1);
    if (surface === null || surface === undefined) throw new Error("no card surface");
    expect(surface.dataset.material).toBe("regular");
    expect(surface.dataset.elevation).toBe("1");
    expect(surface.dataset.role).toBe("card");
    expect(surface.getAttribute("style")).toBeNull();
    expect(pane?.dataset.material).toBeUndefined();
    expect(surface.outerHTML).not.toMatch(/--material-|inset[ _]0[ _]0[ _]0[ _]1px/);
    expect(classesOf(surface).sort()).toEqual([
      "absolute",
      "inset-0",
      "pointer-events-none",
      "rounded-panel",
    ]);
    expect(surface.className).not.toMatch(/(?:^|\s)(?:[\w-]+:)?(?:border|ring)(?:-|\s|$)/);
  });

  test("field rows stack inside their card and cap the control", () => {
    const view = mount();
    const rows = Array.from(
      view.container.querySelectorAll<HTMLElement>('[data-slot="settings-field-row"]'),
    );

    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const classes = classesOf(row);
      expect(classes).toContain("flex-col");
      expect(classes).not.toContain("grid");
      expect(row.className).not.toContain("grid-cols-[");

      const control = row.lastElementChild;
      if (!(control instanceof HTMLElement)) throw new Error("field row has no control");
      expect(control.className).toContain("max-w-(--field-control-max)");
      expect(row.closest('[data-slot="settings-section"]')).not.toBeNull();
    }
  });

  test("small segmented controls keep their natural width", () => {
    const view = mount();
    const segmented = new Map(
      Array.from(
        view.container.querySelectorAll<HTMLElement>('[data-slot="segmented"]'),
        (node) => [node.getAttribute("aria-label"), node],
      ),
    );

    const density = segmented.get("Density");
    expect(density?.dataset.sizing).toBe("intrinsic");
    expect(density?.classList.contains("w-full")).toBe(false);

    const preset = segmented.get("Preset");
    expect(preset?.dataset.sizing).toBe("fill");
    expect(preset?.classList.contains("w-full")).toBe(true);
  });

  test("sliders share one track cap with the value beside the track", () => {
    const view = mount();
    const sliders = Array.from(
      view.container.querySelectorAll<HTMLElement>('[data-slot="slider"]'),
    );

    expect(sliders.length).toBeGreaterThan(0);
    for (const slider of sliders) {
      expect(slider.className).toContain("max-w-(--slider-track-max)");
      expect(slider.parentElement?.className).toContain("gap-field");
      expect(slider.nextElementSibling?.className).toContain("w-14");
    }
  });

  test("light motion writes the dataset and the store", () => {
    const view = mount();

    fireEvent.click(view.getByRole("radio", { name: "Full" }));

    expect(readStore().lightMotion).toBe("full");
    expect(document.documentElement.dataset.lightMotion).toBe("full");
    expect(readStore().sunAzimuth).toBe(DEFAULT_APPEARANCE.sunAzimuth);
  });

  test("sun sliders write the store", async () => {
    const view = mount();

    const azimuthHintId = view
      .getByRole("group", { name: "Sun azimuth" })
      .getAttribute("aria-describedby");
    expect(azimuthHintId).not.toBeNull();
    expect(view.container.querySelector(`[id="${azimuthHintId ?? ""}"]`)?.textContent).toBe(
      "Bearing of the key light in degrees.",
    );

    setSlider(view, "Sun azimuth", 200);
    await frame();

    expect(Math.abs(readStore().sunAzimuth - 200)).toBeLessThanOrEqual(1);

    setSlider(view, "Sun elevation", 60);
    await frame();

    expect(Math.abs(readStore().sunElevation - 60)).toBeLessThanOrEqual(1);
  });

  test("lighting sliders write the store", async () => {
    const view = mount();

    setSlider(view, "Ambient intensity", 1.25);
    await frame();

    expect(readStore().ambientIntensity).toBeCloseTo(1.25, 2);

    setSlider(view, "Noise", 0.4);
    await frame();

    expect(readStore().noise).toBeCloseTo(0.4, 2);
  });

  test("market colors repaint the root", async () => {
    const view = mount();

    fireEvent.click(view.getByRole("radio", { name: "Swapped" }));

    expect(readStore().marketColors).toBe("swapped");
    await frame();
    expect(document.documentElement.dataset.marketColors).toBe("swapped");
  });

  test("reset all restores theme, material and light defaults", () => {
    const view = mount();

    setSlider(view, "Sun azimuth", 200);
    setSlider(view, "Fill alpha", 0.8);
    setSlider(view, "Scrim", 0.4);
    setSlider(view, "Ambient intensity", 1.2);
    setSlider(view, "Noise", 0.4);

    expect(readStore().sunAzimuth).not.toBe(DEFAULT_APPEARANCE.sunAzimuth);
    expect(readStore().materialAlpha).not.toBe(DEFAULT_MATERIAL.materialAlpha);
    expect(readStore().scrim).not.toBe(DEFAULT_MATERIAL.scrim);
    expect(readStore().ambientIntensity).not.toBe(DEFAULT_APPEARANCE.ambientIntensity);
    expect(readStore().noise).not.toBe(DEFAULT_APPEARANCE.noise);

    act(() => {
      useAppStore.setState({ theme: "light", systemTheme: "light" });
    });
    useLayoutStore.setState({ items: [] });

    expect(view.queryByRole("button", { name: "Reset a settings group" })).toBeNull();
    expect(view.queryByRole("menuitem", { name: "Reset Layout" })).toBeNull();

    const resetAll = view.getByRole("button", { name: "Reset all interface settings" });
    expect(resetAll.dataset.role).toBe("control");
    expect(resetAll.className).toContain("h-control");
    expect(resetAll.className).not.toMatch(/\b(?:absolute|fixed|ml-auto)\b/);
    expect(resetAll.querySelector(".type-label")?.textContent).toBe("Reset all");
    expect(useLayoutStore.getState().items).toHaveLength(0);

    const header = view.container.querySelector<HTMLElement>(
      '[data-slot="interface-settings-header"]',
    );
    const grid = view.container.querySelector<HTMLElement>('[data-slot="interface-settings-grid"]');
    if (header === null || grid === null) throw new Error("no pane header");
    expect(header.contains(resetAll)).toBe(true);
    expect(header.textContent).toContain("Theme, light and layout for this device.");
    expect(header.className).toContain("justify-between");
    expect(header.parentElement).toBe(grid.parentElement);
    expect(
      view.container.textContent?.match(/Theme, light and layout for this device/g),
    ).toHaveLength(1);

    fireEvent.click(resetAll);

    expect(readStore().sunAzimuth).toBe(DEFAULT_APPEARANCE.sunAzimuth);
    expect(readStore().sunElevation).toBe(DEFAULT_APPEARANCE.sunElevation);
    expect(readStore().ambientIntensity).toBe(DEFAULT_APPEARANCE.ambientIntensity);
    expect(readStore().noise).toBe(DEFAULT_APPEARANCE.noise);
    expect(readStore().materialAlpha).toBe(DEFAULT_MATERIAL.materialAlpha);
    expect(readStore().materialBlur).toBe(DEFAULT_MATERIAL.materialBlur);
    expect(readStore().materialEdge).toBe(DEFAULT_MATERIAL.materialEdge);
    expect(readStore().materialSheen).toBe(DEFAULT_MATERIAL.materialSheen);
    expect(readStore().scrim).toBe(DEFAULT_MATERIAL.scrim);
    expect(readStore().wallpaper).toEqual({ preset: "sage" });
    expect(useAppStore.getState().theme).toBe("system");
    expect(useLayoutStore.getState().items.length).toBeGreaterThan(0);
  });

  test("wallpaper defaults to sage and stores preset changes", () => {
    const view = mount();

    expect(readStore().wallpaper).toEqual({ preset: "sage" });

    act(() => {
      useAppStore.setState({ theme: "light", systemTheme: "light" });
    });

    expect(readStore().wallpaper).toEqual({ preset: "sage" });

    fireEvent.click(view.getByRole("radio", { name: "None" }));

    expect(readStore().wallpaper).toEqual({ preset: "none" });
  });
});
