/// <reference types="bun-types" />
import "../../../test/setup";
import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { act, within } from "@testing-library/react";
import { createElement } from "react";
import { Link, MemoryRouter, useLocation } from "react-router";
import * as connectWalletLoader from "@/components/connect-wallet-loader";
import { CONNECT_WALLET_KEYS, type ConnectWalletKey } from "@/stores/use-app-store";
import { stubModule } from "../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../test/render";

const walletEntries: ConnectWalletKey[] = [];
let warmCalls = 0;

const loaderScope = stubModule(connectWalletLoader, () => ({
  openConnectWallet: (key: ConnectWalletKey) => {
    walletEntries.push(key);
  },
  warmConnectDialog: () => {
    warmCalls += 1;
  },
}));

const { MobileMenuSheet } = await import("@/layouts/mobile/mobile-menu-sheet");

function LocationProbe() {
  const { pathname } = useLocation();
  return createElement("output", { "data-testid": "location" }, pathname);
}

afterAll(() => {
  loaderScope.restore();
});

afterEach(() => {
  walletEntries.length = 0;
  warmCalls = 0;
  cleanup();
});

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

const menuTrigger = (view: ReturnType<typeof mount>): HTMLElement =>
  view.getByRole("button", { name: "Menu" });

const pageIds = (dialog: HTMLElement): string[] =>
  [...dialog.querySelectorAll<HTMLElement>("[data-page]")].map((row) => row.dataset.page ?? "");

const rowOf = (dialog: HTMLElement, id: string): HTMLElement =>
  dialog.querySelector<HTMLElement>(`[data-page="${id}"]`)!;

const ALL_PAGE_IDS = ["search", "wallet", "/alerts", "/settings"];

const ROW_SUBTITLES: readonly (readonly [string, string])[] = [
  ["search", "Markets, pages and features"],
  ["wallet", "Connect and manage the session wallet"],
  ["/alerts", "Price and event notifications"],
  ["/settings", "Appearance, layout and preferences"],
];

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
  test("opens a content-height menu with the first row focused", () => {
    const view = mount();
    const trigger = menuTrigger(view);
    const nav = view.container.querySelector<HTMLElement>("[data-mobile-nav]");
    expect(nav).not.toBeNull();

    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.className).toContain("size-(--nav-h)");
    expect(trigger.className).toContain("rounded-(--nav-r)!");
    expect(trigger.dataset.role).toBe("chrome");
    expect(trigger.dataset.material).toBe("chrome");
    expect(view.queryByRole("dialog")).toBeNull();

    fireEvent.click(trigger);

    expect(trigger.dataset.role).toBe("chrome");
    expect(trigger.dataset.material).toBe("chrome");
    const dialog = view.getByRole("dialog");
    expect(dialog.dataset.sheet).toBe("menu");
    expect(dialog.getAttribute("aria-label")).toBe("Menu");
    expect(dialog.hasAttribute("aria-modal")).toBe(false);
    expect(dialog.dataset.role).toBe("overlay");
    expect(dialog.dataset.light).toBe("true");
    expect("material" in dialog.dataset).toBe(false);
    expect("glass" in dialog.dataset).toBe(false);
    expect(nav!.contains(dialog)).toBe(false);
    expect(document.body.contains(nav!)).toBe(true);

    expect(dialog.className).toContain("z-(--z-nav)");
    expect(dialog.className).not.toContain("bg-(--menu-sheet-fill)");
    expect(dialog.className).not.toContain("shadow-(--menu-sheet-shadow)");
    expect(dialog.className).not.toContain("gradient");
    expect(dialog.className).not.toContain("backdrop-");
    expect(dialog.querySelector("[data-material], [data-glass], [data-role='overlay']")).toBeNull();

    const backdrop = document.querySelector<HTMLElement>("[data-overlay-backdrop]");
    expect(backdrop).not.toBeNull();
    expect(backdrop!.className).toContain("z-[calc(var(--z-nav)-1)]");
    expect(backdrop!.className).toContain("bg-(--menu-scrim)");
    expect(backdrop!.contains(trigger)).toBe(false);

    expect(within(dialog).queryByRole("searchbox")).toBeNull();
    expect(within(dialog).queryByRole("textbox")).toBeNull();
    expect(dialog.querySelector("input")).toBeNull();

    expect(pageIds(dialog)).toEqual(ALL_PAGE_IDS);
    expect(
      [...dialog.querySelectorAll<HTMLElement>("[data-row-title]")].map(
        (title) => title.textContent,
      ),
    ).toEqual(["Search", "Wallet", "Alerts", "Settings"]);

    for (const [id, subtitle] of ROW_SUBTITLES) {
      const row = rowOf(dialog, id);
      expect(row.className).not.toContain("shadow-");
      expect(row.className).toContain("min-h-(--menu-row-h)");
      expect(row.className).toContain("items-center");
      expect(row.querySelector("[data-material]")).toBeNull();

      const icons = row.querySelectorAll("svg");
      expect(icons).toHaveLength(2);
      const leading = icons[0]!;
      expect(leading.getAttribute("aria-hidden")).toBe("true");
      expect(leading.getAttribute("class")).toContain("[stroke-width:1.5]");
      const chevron = icons[1]!;
      expect(chevron.getAttribute("aria-hidden")).toBe("true");
      expect(chevron.getAttribute("class")).toContain("size-icon-sm");
      expect(chevron.getAttribute("class")).toContain("text-muted-foreground");
      expect(row.lastElementChild).toBe(chevron);

      const titles = row.querySelectorAll<HTMLElement>("[data-row-title]");
      expect(titles).toHaveLength(1);
      expect(titles[0]!.className).toContain("text-(length:--sheet-title)");
      expect(titles[0]!.className).toContain("leading-(--line-height-title)");
      expect(titles[0]!.className).toContain("font-medium");
      expect(titles[0]!.className).toContain("truncate");

      const subtitles = row.querySelectorAll<HTMLElement>("[data-row-subtitle]");
      expect(subtitles).toHaveLength(1);
      expect(subtitles[0]!.textContent).toBe(subtitle);
      expect(subtitles[0]!.className).toContain("text-(length:--sheet-subtitle)");
      expect(subtitles[0]!.className).toContain("leading-(--line-height-body)");
      expect(subtitles[0]!.className).toContain("text-muted-foreground");
      expect(subtitles[0]!.className).toContain("truncate");
    }

    expect(document.activeElement).toBe(rowOf(dialog, "search"));

    for (const label of ["Home", "Portfolio", "Whales", "Calendar"]) {
      expect(within(dialog).queryByText(label)).toBeNull();
    }
  });

  test("navigates to the search page and closes the sheet", async () => {
    const view = mount();
    fireEvent.click(menuTrigger(view));
    const dialog = view.getByRole("dialog");

    fireEvent.click(rowOf(dialog, "search"));

    expect(view.getByTestId("location").textContent).toBe("/search");

    await settleExit();

    expect(view.queryByRole("dialog")).toBeNull();
  });

  test("navigates alerts and settings rows and closes the sheet", async () => {
    const view = mount();
    fireEvent.click(menuTrigger(view));
    fireEvent.click(rowOf(view.getByRole("dialog"), "/alerts"));

    expect(view.getByTestId("location").textContent).toBe("/alerts");

    await settleExit();

    expect(view.queryByRole("dialog")).toBeNull();

    fireEvent.click(menuTrigger(view));
    fireEvent.click(rowOf(view.getByRole("dialog"), "/settings"));

    expect(view.getByTestId("location").textContent).toBe("/settings");

    await settleExit();

    expect(view.queryByRole("dialog")).toBeNull();
  });

  test("sends the Wallet page through the connect flow and closes the sheet", async () => {
    const view = mount();
    fireEvent.click(menuTrigger(view));
    const dialog = view.getByRole("dialog");
    const wallet = rowOf(dialog, "wallet");

    fireEvent.pointerDown(wallet);
    expect(warmCalls).toBe(1);

    fireEvent.click(wallet);

    expect(walletEntries).toEqual([CONNECT_WALLET_KEYS.nav]);
    expect(view.getByTestId("location").textContent).toBe("/portfolio");

    await settleExit();

    expect(view.queryByRole("dialog")).toBeNull();
  });

  test("closes from the X control and returns focus to the trigger", async () => {
    const view = mount();
    const trigger = menuTrigger(view);
    trigger.focus();

    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(view.getAllByRole("dialog")).toHaveLength(1);

    fireEvent.click(trigger);

    await settleExit();

    expect(view.queryByRole("dialog")).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
    expect(trigger.dataset.open).toBeUndefined();
  });

  test("closes on Escape and returns focus to the trigger", async () => {
    const view = mount();
    const trigger = menuTrigger(view);

    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape" });

    await settleExit();

    expect(view.getByTestId("location").textContent).toBe("/portfolio");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
  });

  test("closes on the backdrop without changing the route", async () => {
    const view = mount();
    fireEvent.click(menuTrigger(view));

    const backdrop = document.querySelector<HTMLElement>("[data-overlay-backdrop]");
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop!);

    await settleExit();

    expect(view.queryByRole("dialog")).toBeNull();
    expect(view.getByTestId("location").textContent).toBe("/portfolio");
  });

  test("opens the same ordered list with first-row focus each time", async () => {
    const view = mount();
    fireEvent.click(menuTrigger(view));
    expect(pageIds(view.getByRole("dialog"))).toEqual(ALL_PAGE_IDS);
    expect(document.activeElement).toBe(rowOf(view.getByRole("dialog"), "search"));

    fireEvent.keyDown(document, { key: "Escape" });
    await settleExit();

    fireEvent.click(menuTrigger(view));
    const dialog = view.getByRole("dialog");
    expect(pageIds(dialog)).toEqual(ALL_PAGE_IDS);
    expect(document.activeElement).toBe(rowOf(dialog, "search"));
  });

  test("reverses an in-flight exit from the value on screen", async () => {
    const frames = manualFrames();
    try {
      const view = mount();
      const trigger = menuTrigger(view);

      fireEvent.click(trigger);
      const sheet = view.getByRole("dialog");
      const scrim = document.querySelector<HTMLElement>("[data-overlay-backdrop]");
      expect(scrim).not.toBeNull();
      await stepFrames(frames, 6);

      const opening = Number(scrim!.style.opacity);
      expect(opening).toBeGreaterThan(0.1);
      expect(opening).toBeLessThan(1);
      expect(sheet.style.transform).not.toBe("");

      fireEvent.click(trigger);
      await stepFrames(frames, 4);

      const midway = Number(scrim!.style.opacity);
      expect(midway).toBeGreaterThan(0.05);
      expect(midway).toBeLessThan(opening);

      fireEvent.click(trigger);

      expect(view.getByRole("dialog")).toBe(sheet);
      await stepFrames(frames, 1);
      expect(Number(scrim!.style.opacity)).toBeGreaterThan(midway - 0.1);

      await stepFrames(frames, 60);
      expect(view.getByRole("dialog")).toBe(sheet);
      expect(sheet.style.transform).toBe("");
      expect(scrim!.style.opacity).toBe("");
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
      const trigger = menuTrigger(view);

      fireEvent.click(trigger);
      const sheet = view.getByRole("dialog");
      const scrim = document.querySelector<HTMLElement>("[data-overlay-backdrop]");
      expect(scrim).not.toBeNull();

      for (let index = 0; index < 4; index += 1) {
        await stepFrames(frames, 1);
        const faded = Number(scrim!.style.opacity);
        expect(faded).toBeGreaterThan(0);
        expect(faded).toBeLessThan(1);
        expect(sheet.style.transform).toBe("");
      }

      await stepFrames(frames, 40);
      expect(scrim!.style.opacity).toBe("");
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

  test("leaves the sheet closed after an outside route change and a return", async () => {
    const view = renderDom(
      createElement(
        MemoryRouter,
        { initialEntries: ["/trade/BTC"] },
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
        createElement(Link, { to: "/alerts" }, "Alerts tab"),
        createElement(Link, { to: "/trade/BTC" }, "Trade tab"),
      ),
    );
    const trigger = menuTrigger(view);

    fireEvent.click(trigger);
    expect(view.getByRole("dialog")).toBeDefined();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(view.getByTestId("location").textContent).toBe("/trade/BTC");

    fireEvent.click(view.getByRole("link", { name: "Alerts tab" }));
    expect(view.getByTestId("location").textContent).toBe("/alerts");

    await settleExit();

    /* The keyed remount replaces the control, so each route reads the trigger that is live now. */
    const afterAlerts = menuTrigger(view);
    expect(view.queryByRole("dialog")).toBeNull();
    expect(afterAlerts.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(view.getByRole("link", { name: "Trade tab" }));
    expect(view.getByTestId("location").textContent).toBe("/trade/BTC");

    const afterReturn = menuTrigger(view);
    expect(view.queryByRole("dialog")).toBeNull();
    expect(afterReturn.getAttribute("aria-expanded")).toBe("false");
    expect(afterReturn.dataset.open).toBeUndefined();
    expect(afterReturn.getAttribute("aria-label")).toBe("Menu");
  });

  test("locks the mobile scroll owner instead of the body and restores it", async () => {
    const view = mount();
    const owner = view.container.querySelector<HTMLElement>("[data-mobile-scroll]");
    expect(owner).not.toBeNull();
    const bodyOverflow = document.body.style.overflow;

    fireEvent.click(menuTrigger(view));
    expect(owner!.style.overflow).toBe("hidden");
    expect(document.body.style.overflow).toBe(bodyOverflow);

    fireEvent.keyDown(document, { key: "Escape" });

    await settleExit();

    expect(owner!.style.overflow).toBe("");
    expect(document.body.style.overflow).toBe(bodyOverflow);
  });

  test("releases the scroll lock when closing even if exit frames are throttled", () => {
    const frames = manualFrames();
    try {
      const view = mount();
      const owner = view.container.querySelector<HTMLElement>("[data-mobile-scroll]");
      expect(owner).not.toBeNull();

      fireEvent.click(menuTrigger(view));
      expect(owner!.style.overflow).toBe("hidden");

      fireEvent.keyDown(document, { key: "Escape" });

      expect(owner!.style.overflow).toBe("");
      expect(view.queryByRole("dialog")).not.toBeNull();
    } finally {
      frames.restore();
    }
  });
});
