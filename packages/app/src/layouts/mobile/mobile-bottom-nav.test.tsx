/// <reference types="bun-types" />
import "../../../test/setup";
import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { within } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter, useLocation } from "react-router";
import * as connectWalletLoader from "@/components/connect-wallet-loader";
import { defaultInstrumentPath } from "@/lib/route-registry";
import { stubModule } from "../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../test/render";

const loaderScope = stubModule(connectWalletLoader, () => ({
  openConnectWallet: () => {},
  warmConnectDialog: () => {},
  ConnectWalletMount: () => null,
}));

const { MobileBottomNav } = await import("@/layouts/mobile/mobile-bottom-nav");

afterAll(() => {
  loaderScope.restore();
});

afterEach(() => {
  cleanup();
});

function LocationProbe() {
  const { pathname } = useLocation();
  return createElement("output", { "data-testid": "location" }, pathname);
}

const mount = (pathname: string = "/portfolio") =>
  renderDom(
    createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(MobileBottomNav)),
  );

const mountInShell = (pathname: string) =>
  renderDom(
    createElement(
      MemoryRouter,
      { initialEntries: [pathname] },
      createElement(
        "div",
        { "data-shell": "mobile" },
        createElement("div", { "data-testid": "scroller", "data-mobile-scroll": "" }),
        createElement(MobileBottomNav),
        createElement(LocationProbe),
      ),
    ),
  );

const navOf = (view: ReturnType<typeof mount>): HTMLElement =>
  view.getByRole("navigation", { name: "Primary" });

const rootOf = (nav: HTMLElement): HTMLElement => {
  const root = nav.closest<HTMLElement>("[data-mobile-nav-root]");
  if (root === null) throw new Error("missing mobile nav root");
  return root;
};

const controlsOf = (scope: HTMLElement): HTMLElement[] => [
  ...scope.querySelectorAll<HTMLElement>("a[href], button"),
];

const controlName = (control: Element): string =>
  control.getAttribute("aria-label") ?? control.textContent?.trim() ?? "";

describe("mobile bottom nav", () => {
  test("draws four destinations in the pill and a separate menu island", () => {
    const view = mount();
    const nav = navOf(view);
    const root = rootOf(nav);
    const links = within(nav).getAllByRole("link");

    expect(links.map(controlName)).toEqual(["Calendar", "Whales", "Portfolio", "Home"]);
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/calendar",
      "/whales",
      "/portfolio",
      defaultInstrumentPath(),
    ]);

    const menu = view.getByRole("button", { name: "Menu" });
    expect(menu.getAttribute("aria-haspopup")).toBe("dialog");
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(menu.dataset.menuTrigger).toBe("");
    expect(nav.contains(menu)).toBe(false);
    expect(root.contains(menu)).toBe(true);
    expect(controlsOf(root)).toHaveLength(5);
    expect(within(nav).queryByRole("button")).toBeNull();
  });

  test("keeps a destination active on its detail screens", () => {
    const cases: readonly (readonly [string, string])[] = [
      ["/", "Home"],
      ["/trade/ETH", "Home"],
      ["/portfolio/0xabc", "Portfolio"],
      ["/whales/0xabc", "Whales"],
      ["/calendar", "Calendar"],
    ];

    for (const [pathname, label] of cases) {
      const view = mount(pathname);
      const nav = navOf(view);
      expect(within(nav).getByRole("link", { name: label }).getAttribute("aria-current")).toBe(
        "page",
      );
      expect(nav.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
      cleanup();
    }
  });

  test("opens the menu from the island", () => {
    const view = mount();
    fireEvent.click(view.getByRole("button", { name: "Menu" }));

    const dialog = view.getByRole("dialog");
    expect(dialog.getAttribute("aria-label")).toBe("Menu");
    expect(within(dialog).queryByRole("searchbox")).toBeNull();
    expect(
      [...dialog.querySelectorAll<HTMLElement>("[data-page]")].map((row) => row.dataset.page),
    ).toEqual(["search", "wallet", "/alerts", "/settings"]);
    expect(within(dialog).getByText("Search")).toBeDefined();
    expect(within(dialog).getByText("Wallet")).toBeDefined();
    expect(within(dialog).getByText("Alerts")).toBeDefined();
    expect(within(dialog).getByText("Settings")).toBeDefined();
    expect(within(dialog).queryByText("Account")).toBeNull();
    expect(view.getByRole("button", { name: "Menu" }).getAttribute("aria-expanded")).toBe("true");
  });

  test("returns the active destination to its root and scrolls to top", () => {
    const view = mountInShell("/portfolio");
    const scroller = view.getByTestId("scroller");
    scroller.scrollTop = 240;

    fireEvent.click(within(navOf(view)).getByRole("link", { name: "Portfolio" }));

    expect(scroller.scrollTop).toBe(0);
    expect(view.getByTestId("location").textContent).toBe("/portfolio");

    cleanup();

    const detail = mountInShell("/portfolio/0xabc");
    fireEvent.click(within(navOf(detail)).getByRole("link", { name: "Portfolio" }));

    expect(detail.getByTestId("location").textContent).toBe("/portfolio");
  });

  test("hides the whole nav group while the chrome is fullscreen", () => {
    const view = renderDom(
      <MemoryRouter initialEntries={["/settings"]}>
        <MobileBottomNav hidden />
      </MemoryRouter>,
    );
    const root = view.container.querySelector<HTMLElement>("[data-mobile-nav-root]");
    const nav = view.container.querySelector<HTMLElement>("nav[aria-label='Primary']");

    expect(root).not.toBeNull();
    expect(nav).not.toBeNull();
    expect(root!.hasAttribute("hidden")).toBe(true);
    expect(nav!.hasAttribute("hidden")).toBe(true);
    expect(root!.querySelector("[data-menu-trigger]")).not.toBeNull();
  });
});
