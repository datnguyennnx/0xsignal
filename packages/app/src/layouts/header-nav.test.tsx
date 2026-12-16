/// <reference types="bun-types" />
import "../../test/setup";
import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { within } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router";
import type { AggregatedMarket } from "@0xsignal/shared";
import { cleanup, fireEvent, renderDom } from "../../test/render";
import { stubModule } from "../../test/isolate";
import { market } from "@/test/fixtures";
import { queryKeys } from "@/lib/query-keys";
import { defaultInstrumentPath } from "@/lib/route-registry";
import * as walletProviderModule from "@/components/wallet-provider";
import type { NavRoute } from "@/lib/routes";

type MockNavRoute = NavRoute & { navIcon: string };

const navRoute = (path: string, navLabel: string, navIcon: string): NavRoute =>
  ({
    path,
    navLabel,
    navIcon,
    handle: {
      chunk: "portfolio",
      preload: () => Promise.resolve(),
    },
  }) as MockNavRoute;

const NAV_ROUTES: NavRoute[] = [
  navRoute("/trade", "Trade", "candlestick"),
  navRoute("/portfolio", "Portfolio", "wallet"),
  navRoute("/whales", "Whales", "fish"),
  navRoute("/calendar", "Calendar", "calendar"),
  navRoute("/alerts", "Alerts", "bell"),
];

const routesModule = await import("@/lib/routes");
const realNavRoutes = [...routesModule.NAV_ROUTES];

// A data export cannot be stubbed in place, so extend the live table and take the extra row back.
const addedRoutes = NAV_ROUTES.filter(
  (route) => !realNavRoutes.some((real) => real.path === route.path),
);
routesModule.NAV_ROUTES.push(...addedRoutes);

const walletProvider = stubModule(walletProviderModule, () => ({
  useWalletAvailable: () => true,
}));

const { MainLayout } = await import("@/layouts/main-layout");

afterAll(() => {
  for (const route of addedRoutes) {
    const index = routesModule.NAV_ROUTES.indexOf(route);
    if (index !== -1) routesModule.NAV_ROUTES.splice(index, 1);
  }
  walletProvider.restore();
});

afterEach(() => {
  cleanup();
});

const mount = (pathname: string, markets?: readonly AggregatedMarket[]) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (markets !== undefined) client.setQueryData(queryKeys.market.meta(), markets);

  return renderDom(
    createElement(
      QueryClientProvider,
      { client },
      createElement(
        MemoryRouter,
        { initialEntries: [pathname] },
        createElement(MainLayout, null, createElement("div", null, "page")),
      ),
    ),
  );
};

const classTokens = (element: Element | null): string[] =>
  (element?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

const hasClass = (element: Element | null, token: string): boolean =>
  classTokens(element).includes(token);

const primaryNav = (view: ReturnType<typeof mount>): HTMLElement =>
  view.getByRole("navigation", { name: "Primary" });

const sectionsOf = (header: Element | null): HTMLElement[] => [
  ...(header?.querySelectorAll<HTMLElement>("[data-header-section]") ?? []),
];

const actionsOf = (header: Element | null): HTMLElement | null =>
  header?.querySelector("[data-header-actions]") ?? null;

describe("header navigation", () => {
  test("keeps four real destinations in the route table", () => {
    expect(realNavRoutes.map((route) => route.navLabel)).toEqual([
      "Trade",
      "Portfolio",
      "Whales",
      "Calendar",
    ]);
    expect(NAV_ROUTES.map((route) => route.navLabel)).toEqual([
      "Trade",
      "Portfolio",
      "Whales",
      "Calendar",
      "Alerts",
    ]);
  });

  test("keeps only the wordmark in the brand slot with no chrome surface", () => {
    const view = mount("/");
    const brand = sectionsOf(view.container.querySelector("header"))[0]!;

    expect(brand.dataset.headerSection).toBe("brand");
    expect(brand.dataset.role).toBeUndefined();
    expect("material" in brand.dataset).toBe(false);
    const home = within(brand).getByRole("link", { name: "0xsignal" });
    expect(home.getAttribute("href")).toBe("/");
    expect(within(brand).queryAllByRole("button")).toHaveLength(0);
    expect(brand.querySelector("nav")).toBeNull();
  });

  test("keeps only nav and actions as chrome capsules", () => {
    const view = mount("/portfolio");
    const header = view.container.querySelector("header");
    const sections = sectionsOf(header);

    expect(sections.map((section) => section.dataset.headerSection)).toEqual([
      "brand",
      "nav",
      "actions",
    ]);
    const chrome = sections.filter((section) => section.dataset.role === "chrome");
    expect(chrome.map((section) => section.dataset.headerSection)).toEqual(["nav", "actions"]);
    for (const section of chrome) {
      expect(section.dataset.material).toBe("chrome");
    }
    expect(header?.querySelectorAll("[data-material]")).toHaveLength(2);
  });

  test("centers a text-only nav with the route labels and no icons", () => {
    const view = mount("/portfolio");
    const nav = primaryNav(view);
    const links = within(nav).getAllByRole("link");

    expect(links.map((link) => link.textContent?.trim())).toEqual(
      NAV_ROUTES.map((route) => route.navLabel),
    );
    for (const link of links) {
      expect(link.querySelector("svg")).toBeNull();
      expect(hasClass(link, "font-semibold")).toBe(true);
      expect(hasClass(link, "font-bold")).toBe(false);
    }

    expect(within(nav).queryAllByRole("button")).toHaveLength(0);
  });

  test("marks the active destination with one travelling pill", () => {
    const view = mount("/portfolio");
    const nav = primaryNav(view);
    const active = within(nav).getByRole("link", { name: "Portfolio" });
    const inactive = within(nav).getByRole("link", { name: "Whales" });

    expect(active.getAttribute("aria-current")).toBe("page");
    expect("active" in active.dataset).toBe(true);
    expect(inactive.hasAttribute("aria-current")).toBe(false);
    expect("active" in inactive.dataset).toBe(false);

    expect(classTokens(active).some((token) => token.startsWith("data-active:bg-"))).toBe(false);
    expect(hasClass(active, "data-active:text-(--selected-ink)")).toBe(true);

    const pills = nav.querySelectorAll<HTMLElement>('[data-slot="nav-active-pill"]');
    expect(pills).toHaveLength(1);
    const pill = pills[0]!;
    expect(nav.firstElementChild).toBe(pill);
    expect(pill.getAttribute("aria-hidden")).toBe("true");
    expect(hasClass(pill, "nav-active-pill")).toBe(true);
    expect(classTokens(pill).some((token) => token.startsWith("border-"))).toBe(false);

    // The travelling pill is tinted by the same nav-slot ramp the mobile slots read.
    const utilities = readFileSync(new URL("../styles/utilities.css", import.meta.url), "utf8");
    const pillRule = /\.nav-active-pill\s*{[^}]*}/.exec(utilities)?.[0] ?? "";
    expect(pillRule).toContain("background-color: var(--nav-slot-selected-fill)");
    expect(pillRule).toContain("box-shadow: var(--selected-shadow)");
    expect(pillRule).not.toContain("background-color: var(--selected-fill)");
  });

  test("orders Bell, standalone Reset, Settings and Connect with no ellipsis", () => {
    const view = mount("/portfolio");
    const header = view.container.querySelector("header");
    const actions = actionsOf(header);
    expect(actions).not.toBeNull();

    const buttons = within(actions!).getAllByRole("button");
    expect(
      buttons.map((button) => button.getAttribute("aria-label") ?? button.textContent?.trim()),
    ).toEqual(["Alerts", "Reset layout", "Settings", "Connect Wallet"]);

    const reset = within(actions!).getByRole("button", { name: "Reset layout" });
    expect(reset.getAttribute("aria-haspopup")).toBeNull();
    expect(reset.closest('[role="menu"]')).toBeNull();

    expect(within(header!).queryByRole("button", { name: "More actions" })).toBeNull();
    expect(within(header!).queryByRole("button", { name: "More" })).toBeNull();
    expect(within(header!).queryAllByRole("menuitem")).toHaveLength(0);
    expect(header!.querySelector("[aria-haspopup='menu']")).toBeNull();
  });

  test("keeps the bell mounted and visible beside the other actions", () => {
    const view = mount("/calendar");
    const header = view.container.querySelector("header");
    const actions = actionsOf(header);
    expect(actions).not.toBeNull();

    expect(Object.hasOwn(actions!.dataset, "bellHidden")).toBe(false);
    expect(actions!.getAttribute("class") ?? "").not.toContain("data-bell-hidden");

    within(actions!).getByRole("button", { name: "Alerts" });
  });

  test("shows the active section title and one menu trigger below sm", () => {
    const view = mount("/portfolio");
    const navSection = sectionsOf(view.container.querySelector("header"))[1]!;

    const mobile = navSection.querySelector<HTMLElement>("[data-header-mobile]");
    expect(mobile).not.toBeNull();
    expect(mobile!.querySelector("[data-header-title]")?.textContent).toBe("Portfolio");

    const triggers = within(mobile!).getAllByRole("button", { name: "Open navigation" });
    expect(triggers).toHaveLength(1);
    expect(triggers[0]!.getAttribute("aria-haspopup")).toBe("dialog");
  });

  test("opens a bottom sheet with the nav landmark and a close", async () => {
    const view = mount("/portfolio");

    fireEvent.click(view.getByRole("button", { name: "Open navigation" }));

    const sheet = view.getByRole("dialog", { name: "Navigation" });
    expect(sheet.dataset.sheet).toBe("nav");

    const nav = within(sheet).getByRole("navigation", { name: "Primary navigation" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.textContent?.trim())).toEqual(
      NAV_ROUTES.map((route) => route.navLabel),
    );

    const active = within(nav).getByRole("link", { name: "Portfolio" });
    expect(active.getAttribute("aria-current")).toBe("page");
    expect(classTokens(active).some((token) => token.includes("selected-fill"))).toBe(true);
    expect(hasClass(active, "data-active:shadow-(--selected-shadow)")).toBe(true);
    expect(hasClass(active, "data-active:text-(--selected-ink)")).toBe(true);
    expect(classTokens(active).some((token) => token.startsWith("border-l"))).toBe(false);
    expect(active.querySelectorAll("svg")).toHaveLength(2);

    const done = within(sheet).getByRole("button", { name: "Done" });
    fireEvent.click(done);
    expect(
      view.getByRole("button", { name: "Open navigation" }).getAttribute("aria-expanded"),
    ).toBe("false");
  });

  test("keeps Connect as the header's only accent control", () => {
    const view = mount("/portfolio");

    const fills = [...view.container.querySelectorAll("header [data-semantic-fill]")];
    expect(fills).toHaveLength(1);
    expect(fills[0]!.textContent).toContain("Connect Wallet");
  });

  test("keeps the wordmark visible at 390", () => {
    const view = mount("/");
    const wordmark = view.getByText("0xsignal");

    expect(wordmark.closest("header")).not.toBeNull();
    expect(wordmark.closest("[class*='max-md:hidden']")).toBeNull();
    expect(wordmark.closest("[class*='max-sm:hidden']")).toBeNull();
  });

  test("drops route scope and the trade symbol from the header", () => {
    const view = mount(defaultInstrumentPath(), [market({ displaySymbol: "BTC/USD" })]);
    const header = view.container.querySelector("header");
    expect(header).not.toBeNull();

    expect(header!.querySelector("[title='BTC/USD']")).toBeNull();
    expect(header!.querySelector("[title='Settings']")).toBeNull();
  });
});
