/// <reference types="bun-types" />
import "../../test/setup";
import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, within } from "@testing-library/react";
import { createElement, type ComponentType, type ReactNode } from "react";
import { MemoryRouter } from "react-router";
import * as walletProviderModule from "@/components/wallet-provider";
import { stubModule } from "../../test/isolate";
import { cleanup, renderDom } from "../../test/render";
import { defaultInstrumentPath } from "@/lib/route-registry";

interface ShellModules {
  MobileShell: ComponentType<{ children?: ReactNode }>;
}

const MOBILE_SHELL_MODULE: string = "../layouts/mobile/mobile-shell";

const loadShellModules = async (): Promise<ShellModules> => {
  const shell = await import(MOBILE_SHELL_MODULE);
  return { MobileShell: (shell as { MobileShell: ShellModules["MobileShell"] }).MobileShell };
};

const walletProvider = stubModule(walletProviderModule, () => ({
  useWalletAvailable: () => true,
}));

afterAll(() => {
  walletProvider.restore();
});

afterEach(() => {
  cleanup();
});

const queryClient = (): QueryClient =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });

const mountShell = (shellModules: ShellModules, pathname: string) =>
  renderDom(
    createElement(
      QueryClientProvider,
      { client: queryClient() },
      createElement(
        MemoryRouter,
        { initialEntries: [pathname] },
        createElement(
          shellModules.MobileShell,
          null,
          createElement("div", { "data-testid": "route-content" }, "Route content"),
        ),
      ),
    ),
  );

const mobileShellOf = (view: ReturnType<typeof mountShell>): HTMLElement => {
  const mobile = view.container.querySelector<HTMLElement>('[data-shell="mobile"]');
  expect(mobile).not.toBeNull();
  return mobile!;
};

const controlsOf = (nav: HTMLElement): HTMLElement[] => [
  ...nav.querySelectorAll<HTMLElement>("a[href], button"),
];

const controlName = (control: Element): string =>
  control.getAttribute("aria-label") ?? control.textContent?.trim() ?? "";

describe("mobile shell", () => {
  test("renders one mobile shell, one main and no header", async () => {
    const shellModules = await loadShellModules();
    const view = mountShell(shellModules, "/portfolio");
    const mobile = mobileShellOf(view);

    expect(view.container.querySelector('[data-shell="desktop"]')).toBeNull();
    expect(view.container.querySelectorAll("[data-shell]")).toHaveLength(1);
    expect(view.getAllByRole("main")).toHaveLength(1);
    expect(view.container.querySelectorAll("header")).toHaveLength(0);
    expect(mobile.querySelectorAll("header")).toHaveLength(0);
    expect(mobile.querySelectorAll("[data-mobile-header], [data-header-mobile]")).toHaveLength(0);

    const main = view.getByRole("main");
    expect(mobile.contains(main)).toBe(true);
    expect(within(main).getByTestId("route-content").textContent).toBe("Route content");
    expect(within(mobile).getAllByRole("navigation")).toHaveLength(1);
  });

  test("draws the four-tab pill and the menu island in order", async () => {
    const shellModules = await loadShellModules();
    const view = mountShell(shellModules, "/portfolio");
    const mobile = mobileShellOf(view);
    const nav = within(mobile).getByRole("navigation", { name: "Primary" });
    const root = nav.closest<HTMLElement>("[data-mobile-nav-root]");
    expect(root).not.toBeNull();

    expect(root!.className).toContain("z-(--z-nav)");
    expect(root!.className).not.toContain("z-(--z-bar)");
    expect(root!.className).toContain("bg-transparent");
    expect(nav.className).toContain("bg-transparent");

    const controls = controlsOf(root!);
    expect(controls).toHaveLength(5);
    expect(controls.map(controlName)).toEqual(["Calendar", "Whales", "Portfolio", "Home", "Menu"]);

    const [calendar, whales, portfolio, home, menu] = controls;
    expect(calendar!.tagName).toBe("A");
    expect(calendar!.getAttribute("href")).toBe("/calendar");
    expect(whales!.getAttribute("href")).toBe("/whales");
    expect(portfolio!.getAttribute("href")).toBe("/portfolio");
    expect(home!.getAttribute("href")).toBe(defaultInstrumentPath());

    expect(menu!.tagName).toBe("BUTTON");
    expect(menu!.getAttribute("aria-haspopup")).toBe("dialog");
    expect(menu!.dataset.menuTrigger).toBe("");

    const capsule = nav.firstElementChild as HTMLElement;
    expect(nav.contains(menu!)).toBe(false);
    expect(capsule.contains(menu!)).toBe(false);
    expect(capsule.querySelectorAll("a[href], button")).toHaveLength(4);
    expect(within(nav).getAllByRole("link")).toHaveLength(4);
    expect(within(nav).queryByRole("button")).toBeNull();

    fireEvent.click(menu!);
    const panel = view.getByRole("dialog");
    expect(panel.getAttribute("aria-label")).toBe("Menu");
    expect(within(panel).queryByRole("searchbox")).toBeNull();
    expect(
      [...panel.querySelectorAll<HTMLElement>("[data-page]")].map((row) => row.dataset.page),
    ).toEqual(["search", "wallet", "/alerts", "/settings"]);
    expect(within(panel).getByText("Settings")).toBeDefined();
    expect(within(panel).queryByText("Account")).toBeNull();
  });

  test("marks the destination that owns the route", async () => {
    const shellModules = await loadShellModules();

    for (const pathname of ["/", "/trade/BTC"]) {
      const view = mountShell(shellModules, pathname);
      const nav = within(mobileShellOf(view)).getByRole("navigation", { name: "Primary" });
      expect(within(nav).getByRole("link", { name: "Home" }).getAttribute("aria-current")).toBe(
        "page",
      );
      expect(nav.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
      cleanup();
    }

    const view = mountShell(shellModules, "/portfolio");
    const mobile = mobileShellOf(view);
    const nav = within(mobile).getByRole("navigation", { name: "Primary" });

    expect(within(nav).getByRole("link", { name: "Portfolio" }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(nav.querySelectorAll('[aria-current="page"]')).toHaveLength(1);

    expect(view.container.querySelectorAll('[aria-label="Open navigation"]')).toHaveLength(0);
    expect(view.container.querySelectorAll('[aria-label="Reset layout"]')).toHaveLength(0);
    expect(view.container.querySelectorAll('button[aria-label="Alerts"]')).toHaveLength(0);
    expect(view.container.querySelectorAll('button[aria-label="Settings"]')).toHaveLength(0);
    expect(mobile.querySelectorAll("[data-header-cta]")).toHaveLength(0);

    cleanup();

    const settings = mountShell(shellModules, "/settings");
    const settingsNav = within(mobileShellOf(settings)).getByRole("navigation", {
      name: "Primary",
    });
    expect(settingsNav.querySelectorAll('[aria-current="page"]')).toHaveLength(0);
    expect(within(settingsNav).getAllByRole("link")).toHaveLength(4);
  });
});
