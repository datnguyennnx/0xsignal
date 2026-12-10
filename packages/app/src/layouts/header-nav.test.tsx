/// <reference types="bun-types" />
import "../../test/setup";
import { afterAll, afterEach, describe, expect, test } from "bun:test";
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

  test("draws three compact pills on a 1fr auto 1fr header", () => {
    const view = mount("/portfolio");
    const header = view.container.querySelector("header");
    expect(header).not.toBeNull();

    for (const token of [
      "grid",
      "grid-cols-[1fr_auto_1fr]",
      "items-center",
      "gap-(--module-gap)",
      "w-full",
      "@container",
    ]) {
      expect(hasClass(header, token)).toBe(true);
    }
    expect(hasClass(header, "w-fit")).toBe(false);

    const sections = sectionsOf(header);
    expect(sections).toHaveLength(3);
    expect([...header!.children]).toEqual(sections);
    expect(sections.map((section) => section.dataset.headerSection)).toEqual([
      "brand",
      "nav",
      "actions",
    ]);

    for (const section of sections) {
      expect(section.dataset.role).toBe("card");
      expect(section.dataset.shape).toBe("capsule");
      expect(hasClass(section, "h-(--module-h)")).toBe(true);
      expect(hasClass(section, "rounded-(--module-r)")).toBe(true);
      expect(hasClass(section, "p-(--module-inset)")).toBe(true);
      expect(hasClass(section, "w-full")).toBe(false);
    }

    expect(hasClass(sections[0]!, "justify-self-start")).toBe(true);
    expect(hasClass(sections[1]!, "justify-self-center")).toBe(true);
    expect(hasClass(sections[2]!, "justify-self-end")).toBe(true);
  });

  test("keeps only the wordmark in the left pill", () => {
    const view = mount("/");
    const brand = sectionsOf(view.container.querySelector("header"))[0]!;

    const home = within(brand).getByRole("link", { name: "0xsignal" });
    expect(home.getAttribute("href")).toBe("/");
    expect(within(brand).queryAllByRole("button")).toHaveLength(0);
    expect(brand.querySelector("nav")).toBeNull();
  });

  test("centers a text-only nav with the route labels and no icons", () => {
    const view = mount("/portfolio");
    const nav = primaryNav(view);
    const links = within(nav).getAllByRole("link");

    expect(links.map((link) => link.textContent?.trim())).toEqual(
      NAV_ROUTES.map((route) => route.navLabel),
    );
    expect(hasClass(nav, "gap-(--header-nav-gap)")).toBe(true);
    for (const link of links) {
      expect(link.querySelector("svg")).toBeNull();
      expect(hasClass(link, "h-(--header-control-h)")).toBe(true);
      expect(hasClass(link, "rounded-(--r-inner)")).toBe(true);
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
  });

  test("measures the pill from the active link inside the track", () => {
    const rectOf = (left: number, width: number): DOMRect =>
      ({
        x: left,
        y: 0,
        left,
        top: 0,
        right: left + width,
        bottom: 36,
        width,
        height: 36,
        toJSON: () => ({}),
      }) as DOMRect;
    const original = Object.getOwnPropertyDescriptor(Element.prototype, "getBoundingClientRect");
    Element.prototype.getBoundingClientRect = function (this: Element) {
      const element = this as HTMLElement;
      if (element.getAttribute("aria-label") === "Primary") return rectOf(100, 300);
      if (element.dataset.preloadPath === "/portfolio") return rectOf(140, 40);
      return rectOf(0, 0);
    };

    try {
      const view = mount("/portfolio");
      const pill = primaryNav(view).querySelector<HTMLElement>('[data-slot="nav-active-pill"]');

      expect(pill?.style.getPropertyValue("--puck-x")).toBe("40");
      expect(pill?.style.getPropertyValue("--puck-w")).toBe("40");
    } finally {
      if (original !== undefined) {
        Object.defineProperty(Element.prototype, "getBoundingClientRect", original);
      }
    }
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

    const bell = within(actions!).getByRole("button", { name: "Alerts" });
    expect(hasClass(bell, "hidden")).toBe(false);
    expect(bell.closest(".hidden")).toBeNull();
  });

  test("keeps the 36/16/1.75 geometry on the actions pill", () => {
    const view = mount("/portfolio");
    const actions = actionsOf(view.container.querySelector("header"));
    expect(actions).not.toBeNull();

    for (const token of [
      "[--row-actions-gap:var(--header-actions-gap)]",
      "[--action-h:var(--header-control-h)]",
      "[--icon-btn:var(--header-control-h)]",
      "[--icon:1rem]",
    ]) {
      expect(hasClass(actions, token)).toBe(true);
    }

    for (const name of ["Alerts", "Reset layout", "Settings"]) {
      const button = within(actions!).getByRole("button", { name });
      expect(button.dataset.shape).toBe("circle");
      const icon = button.querySelector("svg");
      expect(icon?.getAttribute("stroke-width")).toBe("1.75");
      expect(icon?.getAttribute("class")).toContain("size-icon");
    }

    const connect = within(actions!).getByRole("button", { name: "Connect Wallet" });
    expect(hasClass(connect, "h-(--header-control-h)")).toBe(true);
    expect(connect.dataset.semanticFill).toBe("");
  });

  test("reserves the CTA slot and hides it only under sm", () => {
    const view = mount("/portfolio");
    const header = view.container.querySelector("header");
    const actions = actionsOf(header);
    expect(actions).not.toBeNull();

    const cta = actions!.querySelector("[data-header-cta]");
    expect(cta).not.toBeNull();
    expect(hasClass(cta, "max-sm:hidden")).toBe(true);
    const connect = within(cta as HTMLElement).getByRole("button", { name: "Connect Wallet" });
    expect(hasClass(connect, "min-w-(--header-cta-w)")).toBe(true);
  });

  test("shows the active section title and one menu trigger below sm", () => {
    const view = mount("/portfolio");
    const navSection = sectionsOf(view.container.querySelector("header"))[1]!;

    expect(hasClass(navSection, "hidden")).toBe(true);
    expect(hasClass(navSection, "max-sm:flex")).toBe(true);
    expect(hasClass(navSection, "@min-[64rem]:flex")).toBe(true);

    const mobile = navSection.querySelector<HTMLElement>("[data-header-mobile]");
    expect(mobile).not.toBeNull();
    expect(hasClass(mobile, "sm:hidden")).toBe(true);
    expect(mobile!.querySelector("[data-header-title]")?.textContent).toBe("Portfolio");

    const triggers = within(mobile!).getAllByRole("button", { name: "Open navigation" });
    expect(triggers).toHaveLength(1);
    expect(triggers[0]!.getAttribute("aria-haspopup")).toBe("dialog");
  });

  test("opens a bottom sheet with safe area, the nav landmark, 44px rows and a close", async () => {
    const view = mount("/portfolio");

    fireEvent.click(view.getByRole("button", { name: "Open navigation" }));

    const sheet = view.getByRole("dialog", { name: "Navigation" });
    expect(hasClass(sheet, "w-full")).toBe(true);
    expect(hasClass(sheet, "max-w-none")).toBe(true);
    expect(hasClass(sheet, "bottom-0")).toBe(true);
    expect(hasClass(sheet, "pb-[env(safe-area-inset-bottom)]")).toBe(true);
    expect(sheet.dataset.sheet).toBe("nav");

    const nav = within(sheet).getByRole("navigation", { name: "Primary navigation" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.textContent?.trim())).toEqual(
      NAV_ROUTES.map((route) => route.navLabel),
    );
    for (const link of links) {
      expect(hasClass(link, "min-h-(--hit-min)")).toBe(true);
    }

    const active = within(nav).getByRole("link", { name: "Portfolio" });
    expect(active.getAttribute("aria-current")).toBe("page");
    expect(classTokens(active).some((token) => token.includes("selected-fill"))).toBe(true);
    expect(hasClass(active, "data-active:shadow-(--selected-shadow)")).toBe(true);
    expect(hasClass(active, "data-active:text-(--selected-ink)")).toBe(true);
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

  test("keeps the header in flow without hardcoded island geometry", () => {
    const view = mount("/");
    const header = view.container.querySelector("header");
    expect(header).not.toBeNull();

    for (const element of [header!, header!.parentElement!]) {
      expect(hasClass(element, "sticky")).toBe(false);
      expect(hasClass(element, "absolute")).toBe(false);
      expect(hasClass(element, "fixed")).toBe(false);
      expect(element.outerHTML).not.toContain("h-[52px]");
      expect(element.outerHTML).not.toContain("rounded-[26px]");
    }

    for (const element of [header!, ...header!.querySelectorAll("*")]) {
      expect(
        /(?:^|\s)(?:w|min-w|max-w)-\[\d+(?:\.\d+)?(?:px|rem)\]/.test(
          element.getAttribute("class") ?? "",
        ),
      ).toBe(false);
    }
  });

  test("drops route scope and the trade symbol from the header", () => {
    const view = mount(defaultInstrumentPath(), [market({ displaySymbol: "BTC/USD" })]);
    const header = view.container.querySelector("header");
    expect(header).not.toBeNull();

    expect(header!.querySelector("[title='BTC/USD']")).toBeNull();
    expect(header!.querySelector("[title='Settings']")).toBeNull();
  });
});
