/// <reference types="bun-types" />
import "../../test/setup";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { createElement, useEffect, useState } from "react";
import { MemoryRouter } from "react-router";
import { cleanup, fireEvent, renderDom } from "../../test/render";
import { MainLayout } from "@/layouts/main-layout";
import { NAV_ROUTES } from "@/lib/routes";

const COMPACT_WIDTH = 390;
const EXPANDED_WIDTH = 1280;
const COMPACT_HEIGHT = 844;

type MediaChangeListener = (event: { matches: boolean; media: string }) => void;

interface MediaQueryEntry {
  readonly query: string;
  readonly listeners: Set<MediaChangeListener>;
}

const mediaQueries: MediaQueryEntry[] = [];
let viewportWidth = COMPACT_WIDTH;

const ORIGINAL_WINDOW = {
  innerWidth: Object.getOwnPropertyDescriptor(window, "innerWidth"),
  innerHeight: Object.getOwnPropertyDescriptor(window, "innerHeight"),
  matchMedia: Object.getOwnPropertyDescriptor(window, "matchMedia"),
};

const widthMatches = (query: string): boolean => {
  const min = /\(\s*min-width:\s*([\d.]+)(px|rem|em)\s*\)/.exec(query);
  if (min !== null) {
    const px = Number(min[1]) * (min[2] === "px" ? 1 : 16);
    return viewportWidth >= px;
  }

  const max = /\(\s*max-width:\s*([\d.]+)(px|rem|em)\s*\)/.exec(query);
  if (max !== null) {
    const px = Number(max[1]) * (max[2] === "px" ? 1 : 16);
    return viewportWidth <= px;
  }

  return false;
};

const createMediaQueryList = (query: string): MediaQueryList => {
  const entry: MediaQueryEntry = { query, listeners: new Set<MediaChangeListener>() };
  mediaQueries.push(entry);

  const list = {
    get matches() {
      return widthMatches(query);
    },
    media: query,
    onchange: null,
    addEventListener: (type: string, listener: MediaChangeListener | null) => {
      if (type === "change" && listener !== null) entry.listeners.add(listener);
    },
    removeEventListener: (type: string, listener: MediaChangeListener | null) => {
      if (type !== "change" || listener === null) return;
      entry.listeners.delete(listener);
    },
    addListener: (listener: MediaChangeListener) => {
      entry.listeners.add(listener);
    },
    removeListener: (listener: MediaChangeListener) => {
      entry.listeners.delete(listener);
    },
    dispatchEvent: () => false,
  };

  return list as unknown as MediaQueryList;
};

const defineWindowNumber = (name: "innerWidth" | "innerHeight", value: number): void => {
  Object.defineProperty(window, name, { configurable: true, writable: true, value });
};

const restoreWindowProperty = (name: string, descriptor: PropertyDescriptor | undefined): void => {
  if (descriptor === undefined) {
    Reflect.deleteProperty(window, name);
    return;
  }
  Object.defineProperty(window, name, descriptor);
};

const installViewport = (width: number = COMPACT_WIDTH): void => {
  mediaQueries.length = 0;
  viewportWidth = width;
  defineWindowNumber("innerWidth", width);
  defineWindowNumber("innerHeight", COMPACT_HEIGHT);
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: createMediaQueryList,
  });
};

const restoreViewport = (): void => {
  mediaQueries.length = 0;
  restoreWindowProperty("innerWidth", ORIGINAL_WINDOW.innerWidth);
  restoreWindowProperty("innerHeight", ORIGINAL_WINDOW.innerHeight);
  restoreWindowProperty("matchMedia", ORIGINAL_WINDOW.matchMedia);
};

const setViewportWidth = (width: number): void => {
  viewportWidth = width;
  defineWindowNumber("innerWidth", width);
  act(() => {
    window.dispatchEvent(new Event("resize"));
    for (const entry of mediaQueries) {
      const event = { matches: widthMatches(entry.query), media: entry.query };
      for (const listener of Array.from(entry.listeners)) listener(event);
    }
  });
};

let childMounts = 0;

function StatefulChild() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    childMounts += 1;
  }, []);

  return (
    <section data-testid="route-child">
      <button
        type="button"
        onClick={() => {
          setCount((value) => value + 1);
        }}
      >
        Increment
      </button>
      <output data-testid="route-count">{count}</output>
    </section>
  );
}

const mountShell = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderDom(
    createElement(
      QueryClientProvider,
      { client },
      createElement(
        MemoryRouter,
        { initialEntries: ["/portfolio"] },
        createElement(MainLayout, null, createElement(StatefulChild)),
      ),
    ),
  );
};

beforeEach(() => {
  childMounts = 0;
  installViewport();
});

afterEach(() => {
  cleanup();
  restoreViewport();
});

describe("shell integration", () => {
  test("drops the mobile header import from the main layout", () => {
    const source = readFileSync(new URL("../layouts/main-layout.tsx", import.meta.url), "utf8");

    expect(source.includes("mobile-header")).toBe(false);
  });

  test("keeps the route subtree mounted when the viewport selects desktop", async () => {
    const view = mountShell();

    expect(childMounts).toBe(1);
    const mobile = view.container.querySelector<HTMLElement>('[data-shell="mobile"]');
    expect(mobile).not.toBeNull();
    expect(view.container.querySelector('[data-shell="desktop"]')).toBeNull();
    expect(view.getAllByRole("main")).toHaveLength(1);
    expect(mobile!.contains(view.getByRole("main"))).toBe(true);
    expect(mobile!.querySelectorAll("header")).toHaveLength(0);
    expect(view.container.querySelectorAll("header")).toHaveLength(0);
    expect(mobile!.querySelectorAll("[data-mobile-header]")).toHaveLength(0);
    expect(document.querySelectorAll('[data-slot="side-panel-region"]').length).toBeLessThanOrEqual(
      1,
    );

    const bottomNav = mobile!.querySelector<HTMLElement>("[data-mobile-nav]");
    expect(bottomNav).not.toBeNull();
    expect(mobile!.querySelectorAll("nav")).toHaveLength(1);
    expect([...bottomNav!.querySelectorAll("a[href], button")]).toHaveLength(5);
    expect(within(bottomNav!).getByRole("link", { name: "Home" })).toBeDefined();

    const child = view.getByTestId("route-child");
    fireEvent.click(within(child).getByRole("button", { name: "Increment" }));
    fireEvent.click(within(child).getByRole("button", { name: "Increment" }));
    expect(within(child).getByTestId("route-count").textContent).toBe("2");

    fireEvent.click(within(bottomNav!).getByRole("button", { name: /menu/i }));
    expect(view.getAllByRole("dialog")).toHaveLength(1);
    expect(mobile!.contains(bottomNav!)).toBe(true);
    expect(bottomNav!.isConnected).toBe(true);

    fireEvent.keyDown(document, { key: "Escape" });
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 180);
      });
    });
    expect(view.queryByRole("dialog")).toBeNull();
    expect(view.container.querySelectorAll('[data-shell="mobile"]')).toHaveLength(1);
    expect(view.getAllByRole("main")).toHaveLength(1);
    expect(within(child).getByTestId("route-count").textContent).toBe("2");
    expect(view.getByTestId("route-child")).toBe(child);
    expect(childMounts).toBe(1);
    expect(document.querySelectorAll('[data-slot="side-panel-region"]').length).toBeLessThanOrEqual(
      1,
    );

    setViewportWidth(EXPANDED_WIDTH);

    const desktop = view.container.querySelector<HTMLElement>('[data-shell="desktop"]');
    expect(desktop).not.toBeNull();
    expect(view.container.querySelector('[data-shell="mobile"]')).toBeNull();
    expect(view.container.querySelectorAll("[data-shell]")).toHaveLength(1);
    expect(view.getAllByRole("main")).toHaveLength(1);
    expect(desktop!.querySelector("header")).not.toBeNull();
    expect(desktop!.contains(view.getByRole("main"))).toBe(true);
    const desktopNav = within(desktop!).getByRole("navigation", { name: "Primary" });
    expect(
      [...desktopNav.querySelectorAll("a[href]")].map((link) => link.textContent?.trim()),
    ).toEqual(NAV_ROUTES.map((route) => route.navLabel));
    expect(within(desktop!).queryByRole("button", { name: /menu/i })).toBeNull();
    expect(view.getByTestId("route-child")).toBe(child);
    expect(within(child).getByTestId("route-count").textContent).toBe("2");
    expect(childMounts).toBe(1);
    expect(document.querySelectorAll('[data-slot="side-panel-region"]').length).toBeLessThanOrEqual(
      1,
    );

    setViewportWidth(COMPACT_WIDTH);

    const restoredMobile = view.container.querySelector<HTMLElement>('[data-shell="mobile"]');
    expect(restoredMobile).not.toBeNull();
    expect(view.container.querySelector('[data-shell="desktop"]')).toBeNull();
    expect(restoredMobile!.querySelector("header")).toBeNull();
    expect(restoredMobile!.querySelector("[data-mobile-nav]")).not.toBeNull();
    expect([
      ...restoredMobile!.querySelectorAll(
        "[data-mobile-nav-root] a[href], [data-mobile-nav-root] button",
      ),
    ]).toHaveLength(5);
    expect(view.getByTestId("route-child")).toBe(child);
    expect(childMounts).toBe(1);
  });

  test("selects the desktop shell when the viewport starts expanded", () => {
    installViewport(EXPANDED_WIDTH);
    const view = mountShell();

    const desktop = view.container.querySelector<HTMLElement>('[data-shell="desktop"]');
    expect(desktop).not.toBeNull();
    expect(view.container.querySelector('[data-shell="mobile"]')).toBeNull();
    expect(view.container.querySelectorAll("[data-shell]")).toHaveLength(1);
    expect(view.getAllByRole("main")).toHaveLength(1);
    expect(desktop!.contains(view.getByRole("main"))).toBe(true);
    expect(desktop!.querySelectorAll("header")).toHaveLength(1);
    expect(desktop!.querySelectorAll("[data-mobile-header]")).toHaveLength(0);
    const desktopNav = within(desktop!).getByRole("navigation", { name: "Primary" });
    expect(
      [...desktopNav.querySelectorAll("a[href]")].map((link) => link.textContent?.trim()),
    ).toEqual(NAV_ROUTES.map((route) => route.navLabel));
    expect(within(desktop!).queryByRole("button", { name: /menu/i })).toBeNull();
    expect(document.querySelectorAll('[data-slot="side-panel-region"]').length).toBeLessThanOrEqual(
      1,
    );
  });
});
