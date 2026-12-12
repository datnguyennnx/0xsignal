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
const NAV_SOURCE = readFileSync(new URL("./mobile-bottom-nav.tsx", import.meta.url), "utf8");
const TOKENS_SOURCE = readFileSync(
  new URL("../../styles/tokens.scale.css", import.meta.url),
  "utf8",
);
const MOTION_SOURCE = readFileSync(
  new URL("../../styles/tokens.motion.css", import.meta.url),
  "utf8",
);
const UTILITIES_SOURCE = readFileSync(
  new URL("../../styles/utilities.css", import.meta.url),
  "utf8",
);
const PRIMITIVE_SOURCE = readFileSync(
  new URL("../../styles/tokens.primitive.css", import.meta.url),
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

const sheetTone = (mode: "light" | "dark"): Rgb => {
  const base = mode === "light" ? tokenColor("--p-paper-raised") : tokenColor("--p-night-raised");
  const canvas = mode === "light" ? tokenColor("--p-paper-canvas") : tokenColor("--p-night-field");
  return over(oklchToLinear(base), mode === "light" ? 0.94 : 0.86, oklchToLinear(canvas));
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
      setTimeout(resolve, 180);
    });
  });
};

describe("mobile menu sheet", () => {
  test("opens a content-height panel spanning the nav group above the button", () => {
    const view = mount();
    const trigger = view.getByRole("button", { name: /menu/i });
    const nav = view.container.querySelector<HTMLElement>("[data-mobile-nav]");
    expect(nav).not.toBeNull();

    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.className).toContain("size-(--nav-h)");
    expect(trigger.className).toContain("shrink-0");
    expect(trigger.className).toContain("rounded-full");
    expect(trigger.dataset.role).toBe("pane");
    expect(trigger.dataset.material).toBe("regular");
    expect(view.queryByRole("dialog")).toBeNull();

    fireEvent.click(trigger);

    const dialog = view.getByRole("dialog");
    expect(dialog.dataset.sheet).toBe("menu");
    expect(dialog.hasAttribute("aria-modal")).toBe(false);
    expect("material" in dialog.dataset).toBe(false);
    expect("glass" in dialog.dataset).toBe(false);
    expect("role" in dialog.dataset).toBe(false);
    expect(nav!.contains(dialog)).toBe(false);
    expect(nav!.hasAttribute("inert")).toBe(false);
    expect(nav!.getAttribute("aria-hidden")).toBeNull();
    expect(document.body.contains(nav!)).toBe(true);

    expect(dialog.className).toContain("z-(--z-nav)");
    expect(dialog.className).toContain("inset-x-(--float-inset)");
    expect(dialog.className).toContain("bottom-(--sheet-bottom)");
    expect(dialog.className).toContain("w-auto");
    expect(dialog.className).toContain("h-fit");
    expect(dialog.className).toContain("max-h-(--sheet-max-h)");
    expect(dialog.className).not.toContain("w-(--sheet-w)");
    expect(dialog.className).not.toContain("right-(--float-inset)");
    expect(dialog.className).not.toContain("70dvh");
    expect(dialog.className).toContain("rounded-(--sheet-r)");
    expect(dialog.className).toContain("bg-(--menu-sheet-fill)");
    expect(dialog.className).toContain("shadow-(--menu-sheet-shadow)");
    expect(dialog.className).toContain("p-(--sheet-pad)");
    expect(dialog.className).toContain("border-0");
    expect(dialog.className).not.toContain("gradient");
    expect(dialog.className).not.toContain("backdrop-");
    expect(dialog.querySelector("[data-material], [data-glass], [data-role='overlay']")).toBeNull();
    expect(MENU_SOURCE).not.toContain("70dvh");

    expect(NAV_SOURCE).toContain("inset-x-(--float-inset)");
    expect(NAV_SOURCE).toContain("bg-transparent");
    expect(MENU_SOURCE).toContain("inset-x-(--float-inset)");
    expect(TOKENS_SOURCE).toContain("--sheet-pad: var(--float-inset);");
    expect(TOKENS_SOURCE).toContain("--sheet-r: 1.75rem;");
    expect(TOKENS_SOURCE).not.toContain("--sheet-w:");
    expect(TOKENS_SOURCE).toContain("--float-inset: 0.75rem;");
    expect(TOKENS_SOURCE).toContain("--nav-h: 3.5rem;");
    expect(TOKENS_SOURCE).toContain("--sheet-gap: 0.5rem;");
    expect(TOKENS_SOURCE).toContain("--sheet-bottom: calc(var(--nav-top) + var(--sheet-gap));");
    expect(TOKENS_SOURCE).toContain("--row-r: calc(var(--row-h) / 2);");
    expect(TOKENS_SOURCE).toContain("--nav-top: calc(var(--nav-bottom) + var(--nav-h));");

    const backdrop = document.querySelector<HTMLElement>("[data-overlay-backdrop]");
    expect(backdrop).not.toBeNull();
    expect(backdrop!.className).toContain("z-[calc(var(--z-nav)-1)]");
    expect(backdrop!.className).toContain("inset-0");
    expect(backdrop!.className).not.toContain("bottom-(--nav-top)");
    expect(backdrop!.className).toContain("bg-(--menu-scrim)");
    expect(backdrop!.className).toContain("mobile-menu-scrim");
    expect(backdrop!.contains(trigger)).toBe(false);

    const links = featureLinks(dialog);
    expect(links).toHaveLength(NAV_ROUTES.length);
    expect(links.map((link) => link.getAttribute("href"))).toEqual(
      NAV_ROUTES.map((route) => route.path),
    );

    for (const link of links) {
      expect(link.className).toContain("min-h-(--row-h)");
      expect(link.className).toContain("rounded-(--row-r)");
      expect(link.className).not.toContain("min-h-16");
      expect(link.className).not.toContain("shadow-");
      expect(link.querySelector("[data-material]")).toBeNull();
    }

    const firstLink = links[0]!;
    const icon = firstLink.querySelector("svg");
    expect(icon?.getAttribute("class")).toContain("size-(--sheet-icon)!");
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

  test("keeps the sheet near-opaque and its row ink at AA in both themes", () => {
    expect(TOKENS_SOURCE).toContain(
      "--menu-sheet-fill: color-mix(in srgb, var(--surface-base) 94%, transparent);",
    );
    expect(TOKENS_SOURCE).toContain(
      "--menu-sheet-fill: color-mix(in srgb, var(--surface-base) 86%, transparent);",
    );
    expect(TOKENS_SOURCE).toContain(
      "--menu-scrim: color-mix(in srgb, var(--p-ink) 24%, transparent);",
    );
    expect(TOKENS_SOURCE).toContain(
      "--menu-scrim: color-mix(in srgb, var(--p-graphite-1000) 40%, transparent);",
    );

    for (const mode of ["light", "dark"] as const) {
      const tone = sheetTone(mode);
      const ink = mode === "light" ? tokenColor("--p-ink") : tokenColor("--p-graphite-25");
      const muted = mode === "light" ? tokenColor("--p-ink-muted") : tokenColor("--p-graphite-300");

      expect(contrast(oklchToLinear(ink), tone)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(oklchToLinear(muted), tone)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("grows from the right corner with a fluid spring and an opacity-only reduce path", () => {
    expect(UTILITIES_SOURCE).toContain("transform-origin: bottom right;");
    expect(UTILITIES_SOURCE).toContain(
      "animation: mobile-sheet-fade-in var(--dur-sheet) linear both;",
    );
    expect(UTILITIES_SOURCE).toContain("translateY(var(--sheet-lift)) scale(0.96);");
    expect(UTILITIES_SOURCE).toContain("animation-timing-function: var(--spring-fluid);");
    expect(UTILITIES_SOURCE).toContain("animation-timing-function: var(--ease-out);");
    expect(MOTION_SOURCE).toContain("--dur-scrim: 160ms;");
    expect(MOTION_SOURCE).toContain("--dur-sheet-exit: calc(var(--dur-sheet) * 0.6);");
    expect(MOTION_SOURCE).toContain("--sheet-lift: 0.5rem;");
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

  test("navigates from a feature and closes the sheet", () => {
    const view = mount();
    fireEvent.click(view.getByRole("button", { name: /menu/i }));

    const dialog = view.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("link", { name: /whales/i }));

    expect(view.queryByRole("dialog")).toBeNull();
    expect(view.getByTestId("location").textContent).toBe("/whales");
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
