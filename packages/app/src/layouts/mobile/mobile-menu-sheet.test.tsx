/// <reference types="bun-types" />
import "../../../test/setup";
import { afterEach, describe, expect, test } from "bun:test";
import { act, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { MobileMenuSheet } from "@/layouts/mobile/mobile-menu-sheet";
import { cleanup, fireEvent, renderDom } from "../../../test/render";
import { NAV_ROUTES } from "@/lib/routes";

function LocationProbe() {
  const { pathname } = useLocation();
  return createElement("output", { "data-testid": "location" }, pathname);
}

afterEach(() => {
  cleanup();
});

const MENU_SOURCE = readFileSync(new URL("./mobile-menu-sheet.tsx", import.meta.url), "utf8");
const CONTRACT_SOURCE = readFileSync(
  new URL("../../components/overlays/sheet-contract.ts", import.meta.url),
  "utf8",
);
const NAV_SOURCE = readFileSync(new URL("./mobile-bottom-nav.tsx", import.meta.url), "utf8");
const TOKENS_SOURCE = readFileSync(
  new URL("../../styles/tokens.scale.css", import.meta.url),
  "utf8",
);
const MOTION_SOURCE = readFileSync(
  new URL("../../styles/tokens.motion.css", import.meta.url),
  "utf8",
);
const PRIMITIVE_SOURCE = readFileSync(
  new URL("../../styles/tokens.primitive.css", import.meta.url),
  "utf8",
);
const MATERIAL_SOURCE = readFileSync(
  new URL("../../styles/tokens.material.css", import.meta.url),
  "utf8",
);

type Rgb = [number, number, number];

const oklchToLinear = ([lightness, chroma, hue]: Rgb): Rgb => {
  const radians = (hue * Math.PI) / 180;
  const a = chroma * Math.cos(radians);
  const b = chroma * Math.sin(radians);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear: Rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return linear.map((channel) => Math.min(1, Math.max(0, channel))) as Rgb;
};

const tokenColor = (name: string): Rgb => {
  const declaration = new RegExp(`${name}:\\s*([^;]+);`).exec(PRIMITIVE_SOURCE);
  const match = /oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)/.exec(declaration?.[1] ?? "");
  if (match?.[3] === undefined) throw new Error(`missing oklch token ${name}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
};

const over = (foreground: Rgb, alpha: number, background: Rgb): Rgb =>
  foreground.map((channel, index) => alpha * channel + (1 - alpha) * background[index]!) as Rgb;

const luminance = ([red, green, blue]: Rgb): number =>
  0.2126 * red + 0.7152 * green + 0.0722 * blue;

const contrast = (first: Rgb, second: Rgb): number => {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

const sheetTone = (mode: "light" | "dark", alpha = materialAlpha()): Rgb => {
  const base = mode === "light" ? tokenColor("--p-paper-raised") : tokenColor("--p-night-raised");
  const canvas = mode === "light" ? tokenColor("--p-paper-canvas") : tokenColor("--p-night-field");
  return over(oklchToLinear(base), (thickFillPercent(mode) / 100) * alpha, oklchToLinear(canvas));
};

/** The sheet is the overlay glass, so its opacity is the thick fill times the alpha dial. */
const THICK_FILL = /--material-thick-fill:[\s\S]*?calc\((\d+)% \* var\(--material-alpha\)\)/;

const materialMode = (mode: "light" | "dark"): string => {
  const lightAt = MATERIAL_SOURCE.indexOf(":root,\n  .light {");
  const darkAt = MATERIAL_SOURCE.indexOf(':is([data-theme="dark"], .dark)');
  if (lightAt === -1 || darkAt === -1) throw new Error("material markers moved");
  return mode === "light" ? MATERIAL_SOURCE.slice(lightAt, darkAt) : MATERIAL_SOURCE.slice(darkAt);
};

const materialAlpha = (): number =>
  Number(/--material-alpha:\s*([\d.]+);/.exec(MATERIAL_SOURCE)?.[1]);

const thickFillPercent = (mode: "light" | "dark"): number => {
  const match = THICK_FILL.exec(materialMode(mode));
  if (match?.[1] === undefined) throw new Error(`missing thick fill for ${mode}`);
  return Number(match[1]);
};

const mount = (pathname: string = "/portfolio") =>
  renderDom(
    createElement(
      MemoryRouter,
      { initialEntries: [pathname] },
      createElement(
        "div",
        { "data-shell": "mobile", "data-mobile-scroll": "" },
        createElement(
          "nav",
          { "data-mobile-nav": "" },
          createElement(MobileMenuSheet),
          createElement(LocationProbe),
        ),
      ),
    ),
  );

const featureLinks = (dialog: HTMLElement): HTMLElement[] => within(dialog).getAllByRole("link");

const settleExit = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 420);
    });
  });
};

interface FrameClock {
  readonly advance: (milliseconds: number) => void;
  readonly restore: () => void;
}

/** Drive the spring frame by frame so its continuity is asserted, not sampled by wall clock. */
const manualFrames = (): FrameClock => {
  const originalFrame = globalThis.requestAnimationFrame;
  const originalCancel = globalThis.cancelAnimationFrame;
  const queued = new Set<FrameRequestCallback>();
  let clock = 0;

  globalThis.requestAnimationFrame = (callback: FrameRequestCallback): number => {
    queued.add(callback);
    return queued.size;
  };
  globalThis.cancelAnimationFrame = (): void => {
    queued.clear();
  };

  return {
    advance: (milliseconds: number): void => {
      clock += milliseconds;
      const due = [...queued];
      queued.clear();
      for (const callback of due) callback(clock);
    },
    restore: (): void => {
      globalThis.requestAnimationFrame = originalFrame;
      globalThis.cancelAnimationFrame = originalCancel;
    },
  };
};

const stepFrames = async (frames: FrameClock, count: number, milliseconds = 16): Promise<void> => {
  for (let index = 0; index < count; index += 1) {
    await act(async () => {
      frames.advance(milliseconds);
    });
  }
};

describe("mobile menu sheet", () => {
  test("opens a content-height panel spanning the nav group above the button", () => {
    const view = mount();
    const trigger = view.getByRole("button", { name: /menu/i });
    const nav = view.container.querySelector<HTMLElement>("[data-mobile-nav]");
    expect(nav).not.toBeNull();

    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.dataset.role).toBe("chrome");
    expect(trigger.dataset.material).toBe("chrome");
    expect(view.queryByRole("dialog")).toBeNull();

    fireEvent.click(trigger);

    const dialog = view.getByRole("dialog");
    expect(dialog.dataset.sheet).toBe("menu");
    expect(dialog.hasAttribute("aria-modal")).toBe(false);
    expect(dialog.dataset.role).toBe("overlay");
    expect(dialog.dataset.material).toBe("thick");
    expect("glass" in dialog.dataset).toBe(false);
    expect(nav!.contains(dialog)).toBe(false);
    expect(nav!.hasAttribute("inert")).toBe(false);
    expect(nav!.getAttribute("aria-hidden")).toBeNull();
    expect(document.body.contains(nav!)).toBe(true);

    expect(dialog.className).toContain("z-(--z-nav)");
    expect(dialog.className).not.toContain("bg-(--menu-sheet-fill)");
    expect(dialog.className).not.toContain("shadow-(--menu-sheet-shadow)");
    expect(dialog.className).not.toContain("gradient");
    expect(dialog.className).not.toContain("backdrop-");
    expect(dialog.querySelector("[data-material], [data-glass], [data-role='overlay']")).toBeNull();

    expect(NAV_SOURCE).toContain("bg-transparent");

    const backdrop = document.querySelector<HTMLElement>("[data-overlay-backdrop]");
    expect(backdrop).not.toBeNull();
    expect(backdrop!.className).toContain("z-[calc(var(--z-nav)-1)]");
    expect(backdrop!.className).toContain("bg-(--menu-scrim)");
    expect(backdrop!.contains(trigger)).toBe(false);

    const links = featureLinks(dialog);
    expect(links).toHaveLength(NAV_ROUTES.length);
    expect(links.map((link) => link.getAttribute("href"))).toEqual(
      NAV_ROUTES.map((route) => route.path),
    );

    for (const link of links) {
      expect(link.className).not.toContain("shadow-");
      expect(link.querySelector("[data-material]")).toBeNull();
    }

    const firstLink = links[0]!;
    const icon = firstLink.querySelector("svg");
    expect(icon?.getAttribute("class")).toContain("[stroke-width:1.5]");

    const title = firstLink.querySelector<HTMLElement>("[data-row-title]");
    const subtitle = firstLink.querySelector<HTMLElement>("[data-row-subtitle]");
    expect(title?.className).toContain("text-(length:--sheet-title)");
    expect(title?.className).toContain("font-medium");
    expect(title?.className).not.toContain("font-semibold");
    expect(subtitle?.className).toContain("text-(length:--sheet-subtitle)");
    expect(subtitle?.className).toContain("text-muted-foreground");

    for (const [index, link] of links.entries()) {
      const route = NAV_ROUTES[index]!;
      const text = (link.textContent ?? "").replaceAll(/\s+/g, " ").trim();

      expect(text.startsWith(route.navLabel)).toBe(true);
      expect(text.length).toBeGreaterThan(route.navLabel.length);
      expect(link.querySelector("svg")).not.toBeNull();
    }

    for (const label of ["Trade", "Portfolio", "Whales", "Calendar"]) {
      expect(within(dialog).getByRole("link", { name: new RegExp(`^${label}`) })).toBeDefined();
    }
  });

  test("keeps the sheet on the overlay glass and its row ink at AA in both themes", () => {
    expect(TOKENS_SOURCE).toContain("--menu-sheet-fill: var(--glass-overlay-fill);");
    expect(TOKENS_SOURCE).toContain("--menu-scrim: var(--scrim);");
    expect(TOKENS_SOURCE.match(/--menu-sheet-fill:/g)).toHaveLength(1);
    expect(TOKENS_SOURCE.match(/--menu-scrim:/g)).toHaveLength(1);

    for (const mode of ["light", "dark"] as const) {
      const ink = mode === "light" ? tokenColor("--p-ink") : tokenColor("--p-graphite-25");
      const muted = mode === "light" ? tokenColor("--p-ink-muted") : tokenColor("--p-graphite-300");

      // The fill is a dial, so AA has to hold at the thin end of the alpha range as well.
      for (const alpha of [0.1, materialAlpha(), 1.2]) {
        const tone = sheetTone(mode, alpha);
        expect(contrast(oklchToLinear(ink), tone)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(oklchToLinear(muted), tone)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test("one spring owns the exit, so no keyframe or clock competes with it", () => {
    expect(MENU_SOURCE).toContain("useSheetPresence");
    expect(CONTRACT_SOURCE).toContain("useSheetPresence");
    expect(CONTRACT_SOURCE).toContain("requestAnimationFrame(advance)");

    expect(MENU_SOURCE).not.toContain("data-closing");
    expect(MENU_SOURCE).not.toContain("mobile-menu-sheet");
    expect(MENU_SOURCE).not.toContain("mobile-menu-scrim");
    expect(MENU_SOURCE).not.toContain("setTimeout");
    expect(CONTRACT_SOURCE).not.toContain("SHEET_EXIT_MS");

    expect(MOTION_SOURCE).toContain("--sheet-lift: 0.5rem;");
  });

  test("reverses an in-flight exit from the opacity on screen", async () => {
    const frames = manualFrames();
    try {
      const view = mount();
      const trigger = view.getByRole("button", { name: /menu/i });

      fireEvent.click(trigger);
      const sheet = view.getByRole("dialog");
      await stepFrames(frames, 6);

      const opening = Number(sheet.style.opacity);
      expect(opening).toBeGreaterThan(0.1);
      expect(opening).toBeLessThan(1);
      expect(sheet.style.transform).not.toBe("");

      fireEvent.click(view.getByRole("button", { name: "Close menu" }));
      await stepFrames(frames, 4);

      const midway = Number(sheet.style.opacity);
      expect(midway).toBeGreaterThan(0.05);
      expect(midway).toBeLessThan(opening);

      fireEvent.click(view.getByRole("button", { name: /menu/i }));

      expect(view.getByRole("dialog")).toBe(sheet);
      await stepFrames(frames, 1);
      expect(Number(sheet.style.opacity)).toBeGreaterThan(midway - 0.1);

      await stepFrames(frames, 60);
      expect(view.getByRole("dialog")).toBe(sheet);
      expect(sheet.style.opacity).toBe("");
      expect(sheet.style.transform).toBe("");
      expect(trigger.getAttribute("aria-expanded")).toBe("true");
    } finally {
      frames.restore();
    }
  });

  test("reduced motion crossfades without any travel", async () => {
    const frames = manualFrames();
    const original = window.matchMedia;
    const reducedList = {
      matches: true,
      media: "(prefers-reduced-motion: reduce)",
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    };
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: () => reducedList,
    });

    try {
      const view = mount();
      const trigger = view.getByRole("button", { name: /menu/i });

      fireEvent.click(trigger);
      const sheet = view.getByRole("dialog");

      for (let index = 0; index < 4; index += 1) {
        await stepFrames(frames, 1);
        const faded = Number(sheet.style.opacity);
        expect(faded).toBeGreaterThan(0);
        expect(faded).toBeLessThan(1);
        expect(sheet.style.transform).toBe("");
      }

      await stepFrames(frames, 40);
      expect(sheet.style.opacity).toBe("");
      expect(sheet.style.transform).toBe("");
    } finally {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: original,
      });
      frames.restore();
    }
  });

  test("toggles the right control to close and back without duplicating the sheet", async () => {
    const view = mount();
    const trigger = view.getByRole("button", { name: /menu/i });

    fireEvent.click(trigger);

    const close = view.getByRole("button", { name: "Close menu" });
    expect(close).toBe(trigger);
    expect(trigger.getAttribute("aria-label")).toBe("Close menu");
    expect(trigger.textContent).toBe("");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(trigger.dataset.material).toBe("thick");
    expect(view.queryByText(/^close$/i)).toBeNull();
    expect(view.getAllByRole("dialog")).toHaveLength(1);
    expect(featureLinks(view.getByRole("dialog"))).toHaveLength(NAV_ROUTES.length);

    fireEvent.click(close);

    await settleExit();

    expect(view.queryByRole("dialog")).toBeNull();
    expect(trigger.getAttribute("aria-label")).toBe("Menu");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    expect(view.getAllByRole("dialog")).toHaveLength(1);
    expect(featureLinks(view.getByRole("dialog"))).toHaveLength(NAV_ROUTES.length);
  });

  test("navigates from a feature and closes the sheet", async () => {
    const view = mount();
    fireEvent.click(view.getByRole("button", { name: /menu/i }));

    const dialog = view.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("link", { name: /whales/i }));

    expect(view.getByTestId("location").textContent).toBe("/whales");

    await settleExit();

    expect(view.queryByRole("dialog")).toBeNull();
  });

  test("closes on Escape or backdrop without changing the active route", async () => {
    const view = mount();
    const trigger = view.getByRole("button", { name: /menu/i });

    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape" });

    await settleExit();

    expect(view.getByTestId("location").textContent).toBe("/portfolio");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(trigger);
    const backdrop = document.querySelector<HTMLElement>("[data-overlay-backdrop]");
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop!);

    await settleExit();

    expect(view.queryByRole("dialog")).toBeNull();
    expect(view.getByTestId("location").textContent).toBe("/portfolio");
  });

  test("locks the mobile scroll owner instead of the body and restores it", async () => {
    const view = mount();
    const owner = view.container.querySelector<HTMLElement>("[data-mobile-scroll]");
    expect(owner).not.toBeNull();
    const bodyOverflow = document.body.style.overflow;

    fireEvent.click(view.getByRole("button", { name: /menu/i }));
    expect(owner!.style.overflow).toBe("hidden");
    expect(document.body.style.overflow).toBe(bodyOverflow);

    fireEvent.keyDown(document, { key: "Escape" });

    await settleExit();

    expect(owner!.style.overflow).toBe("");
    expect(document.body.style.overflow).toBe(bodyOverflow);
  });

  test("selects with neutral ink tint, not a brand tint or a border", () => {
    const view = mount("/portfolio");
    fireEvent.click(view.getByRole("button", { name: /menu/i }));

    const dialog = view.getByRole("dialog");
    const selected = within(dialog)
      .getAllByRole("link")
      .find((link) => link.getAttribute("href") === "/portfolio");
    expect(selected).toBeDefined();
    expect(selected!.dataset.active).toBe("true");
    expect(selected!.className).toContain("bg-(--menu-selected-fill)");
    expect(selected!.className).not.toContain("border");
    expect(selected!.className).not.toContain("shadow-");
  });

  test("replaces the header navigation sheet with the route table", () => {
    expect(MENU_SOURCE.includes("NAV_ROUTES")).toBe(true);
    expect(MENU_SOURCE.includes("lib/routes")).toBe(true);
    expect(MENU_SOURCE.includes("HeaderNavSheet")).toBe(false);
    expect(MENU_SOURCE.includes("header-nav-sheet")).toBe(false);
  });
});
