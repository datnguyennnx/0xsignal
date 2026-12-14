/// <reference types="bun-types" />
import "../../../test/setup";
import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { act, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { MemoryRouter } from "react-router";
import * as connectWalletLoader from "@/components/connect-wallet-loader";
import * as walletProviderModule from "@/components/wallet-provider";
import { CONNECT_WALLET_KEYS, type ConnectWalletKey } from "@/stores/use-app-store";
import { stubModule } from "../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../test/render";
import { defaultInstrumentPath } from "@/lib/route-registry";

const walletEntries: ConnectWalletKey[] = [];

const loaderScope = stubModule(connectWalletLoader, () => ({
  openConnectWallet: (key: ConnectWalletKey) => {
    walletEntries.push(key);
  },
  warmConnectDialog: () => {},
}));

const walletScope = stubModule(walletProviderModule, () => ({
  useWalletAvailable: () => true,
}));

const { MobileBottomNav } = await import("@/layouts/mobile/mobile-bottom-nav");

afterAll(() => {
  loaderScope.restore();
  walletScope.restore();
});

afterEach(() => {
  walletEntries.length = 0;
  cleanup();
});

const mount = (pathname: string = "/portfolio") =>
  renderDom(
    createElement(MemoryRouter, { initialEntries: [pathname] }, createElement(MobileBottomNav)),
  );

const controlsOf = (nav: HTMLElement): HTMLElement[] => [
  ...nav.querySelectorAll<HTMLElement>("a[href], button"),
];

const controlName = (control: Element): string =>
  control.getAttribute("aria-label") ?? control.textContent?.trim() ?? "";

const navRootOf = (nav: HTMLElement): HTMLElement => {
  const root = nav.closest<HTMLElement>("[data-mobile-nav-root]");
  if (root === null) throw new Error("missing mobile nav root");
  return root;
};

const settleExit = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 180);
    });
  });
};

describe("mobile bottom nav", () => {
  test("draws four capsule slots and one right menu button", () => {
    const view = mount();
    const nav = view.getByRole("navigation", { name: "Primary" });
    const root = navRootOf(nav);
    const controls = controlsOf(root);
    expect(controls).toHaveLength(5);

    const [wallet, alerts, settings, home, menu] = controls;
    expect(controls.map(controlName)).toEqual(["Wallet", "Alerts", "Settings", "Home", "Menu"]);

    expect(wallet!.tagName).toBe("BUTTON");
    expect(controlName(wallet!)).toMatch(/wallet/i);

    expect(alerts!.tagName).toBe("A");
    expect(alerts!.getAttribute("href")).toBe("/alerts");
    expect(controlName(alerts!)).toBe("Alerts");

    expect(settings!.tagName).toBe("A");
    expect(settings!.getAttribute("href")).toBe("/settings");
    expect(controlName(settings!)).toBe("Settings");

    expect(home!.tagName).toBe("A");
    expect(home!.getAttribute("href")).toBe(defaultInstrumentPath());
    expect(controlName(home!)).toBe("Home");

    expect(menu!.tagName).toBe("BUTTON");
    expect(controlName(menu!)).toBe("Menu");
    expect(menu!.getAttribute("aria-haspopup")).toBe("dialog");
    expect(controls.at(-1)).toBe(menu);
    expect(menu!.parentElement).toBe(root);
    expect(root.children).toHaveLength(2);
    expect(nav.children).toHaveLength(1);

    const capsule = nav.firstElementChild as HTMLElement;
    expect(capsule.parentElement).toBe(nav);
    expect(capsule.nextElementSibling).toBeNull();
    expect(nav.contains(menu!)).toBe(false);
    expect(within(nav).getAllByRole("link")).toHaveLength(3);
    expect(within(nav).getAllByRole("button")).toHaveLength(1);
    expect(within(root).getAllByRole("button")).toHaveLength(2);
    expect(within(capsule).getAllByRole("link")).toHaveLength(3);
    expect(within(capsule).getAllByRole("button")).toHaveLength(1);
    expect(capsule.querySelectorAll("a[href], button")).toHaveLength(4);
    expect(within(capsule).queryByRole("button", { name: /menu/i })).toBeNull();

    expect(within(nav).queryByRole("link", { name: /^Trade$/ })).toBeNull();
    expect(within(nav).queryByRole("link", { name: /^Portfolio$/ })).toBeNull();
  });

  test("marks Home for the default instrument and the menu for feature routes", () => {
    for (const pathname of ["/", "/trade/BTC"]) {
      const view = mount(pathname);
      const nav = view.getByRole("navigation", { name: "Primary" });
      expect(within(nav).getByRole("link", { name: "Home" }).getAttribute("aria-current")).toBe(
        "page",
      );
      cleanup();
    }

    const alertsView = mount("/alerts");
    const alertsNav = alertsView.getByRole("navigation", { name: "Primary" });
    expect(
      within(alertsNav).getByRole("link", { name: "Alerts" }).getAttribute("aria-current"),
    ).toBe("page");
    expect(within(alertsNav).getByRole("link", { name: "Home" }).hasAttribute("aria-current")).toBe(
      false,
    );

    cleanup();

    const portfolioView = mount("/portfolio");
    const portfolioNav = portfolioView.getByRole("navigation", { name: "Primary" });
    const portfolioMenu = portfolioView.getByRole("button", { name: "Menu" });
    expect(Object.hasOwn(portfolioMenu.dataset, "active")).toBe(true);
    expect(within(portfolioNav).queryByRole("button", { name: /menu/i })).toBeNull();
    expect(within(portfolioNav).queryAllByRole("link", { name: "Portfolio" })).toHaveLength(0);
  });

  test("sources the home route and the menu rows from the route tables", () => {
    const source = readFileSync(new URL("./mobile-bottom-nav.tsx", import.meta.url), "utf8");

    expect(source.includes("defaultInstrumentPath")).toBe(true);
    expect(source.includes("lib/route-registry")).toBe(true);
    expect(source.includes("NAV_ROUTES")).toBe(true);
    expect(source.includes("lib/routes")).toBe(true);
    expect(source.includes("HeaderNavSheet")).toBe(false);
  });

  test("opens the connect-wallet entry from the Wallet slot", () => {
    const view = mount();
    fireEvent.click(view.getByRole("button", { name: /wallet/i }));

    expect(walletEntries).toEqual([CONNECT_WALLET_KEYS.nav]);
  });

  test("morphs the right button to close without leaving the nav band", async () => {
    const view = mount();
    const nav = view.getByRole("navigation", { name: "Primary" });
    const menu = view.getByRole("button", { name: "Menu" });

    expect(menu.dataset.elevation).toBe("1");
    expect(menu.querySelectorAll("svg")).toHaveLength(2);

    fireEvent.click(menu);

    const dialog = view.getByRole("dialog");
    expect(dialog.dataset.sheet).toBe("menu");
    expect(view.container.contains(nav)).toBe(true);
    expect(nav.isConnected).toBe(true);
    expect("open" in menu.dataset).toBe(true);
    expect(menu.dataset.elevation).toBe("2");
    expect(menu.dataset.material).toBe("thick");
    expect(menu.textContent).toBe("");

    const close = view.getByRole("button", { name: "Close menu" });
    expect(close).toBe(menu);
    expect(close.getAttribute("aria-expanded")).toBe("true");
    expect(nav.contains(close)).toBe(false);
    expect(view.queryByText(/^close$/i)).toBeNull();

    fireEvent.click(close);

    await settleExit();

    expect(view.queryByRole("dialog")).toBeNull();
    expect(view.getByRole("button", { name: "Menu" })).toBe(menu);
    expect("open" in menu.dataset).toBe(false);
    expect(menu.dataset.elevation).toBe("1");
    expect(menu.dataset.material).toBe("chrome");
  });

  test("keeps the capsule and the selected slot on the material dials", () => {
    const view = mount("/alerts");
    const nav = view.getByRole("navigation", { name: "Primary" });
    const capsule = nav.firstElementChild as HTMLElement;
    expect(capsule.dataset.role).toBe("chrome");
    expect(capsule.dataset.material).toBe("chrome");

    const active = within(nav).getByRole("link", { name: "Alerts" });
    expect(active.getAttribute("aria-current")).toBe("page");
    expect(active.className).toContain("bg-(--nav-slot-selected-fill)");
    expect(active.className).not.toContain("bg-(--selected-fill)");

    const menu = view.getByRole("button", { name: "Menu" });
    expect(menu.dataset.role).toBe("chrome");
    expect(menu.dataset.material).toBe("chrome");
  });

  test("hides the whole nav group while keeping the menu outside the landmark", () => {
    const view = renderDom(
      createElement(MemoryRouter, { initialEntries: ["/portfolio"] }, <MobileBottomNav hidden />),
    );
    const root = view.container.querySelector<HTMLElement>("[data-mobile-nav-root]");
    const nav = view.container.querySelector<HTMLElement>("nav[aria-label='Primary']");
    const menu = view.container.querySelector<HTMLElement>("[data-menu-trigger]");

    expect(root).not.toBeNull();
    expect(nav).not.toBeNull();
    expect(menu).not.toBeNull();
    expect(root!.hasAttribute("hidden")).toBe(true);
    expect(menu!.closest("[hidden]")).toBe(root);
    expect(nav!.contains(menu!)).toBe(false);
    expect(root!.contains(nav!)).toBe(true);
  });
});
