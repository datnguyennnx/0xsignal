/// <reference types="bun-types" />
import "../../test/setup";
import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { createElement, type ComponentType, type ReactNode } from "react";
import { MemoryRouter } from "react-router";
import * as walletProviderModule from "@/components/wallet-provider";
import { stubModule } from "../../test/isolate";
import { cleanup, renderDom } from "../../test/render";
import { defaultInstrumentPath } from "@/lib/route-registry";
import { NAV_ROUTES } from "@/lib/routes";

interface ShellModules {
  MobileShell: ComponentType<{ children?: ReactNode }>;
}

const MOBILE_SHELL_MODULE: string = "../layouts/mobile/mobile-shell";
const MOBILE_SHELL_SOURCE = new URL("../layouts/mobile/mobile-shell.tsx", import.meta.url);
const MOBILE_TRADE_SOURCE = new URL(
  "../features/asset-detail/mobile/mobile-asset-detail.tsx",
  import.meta.url,
);
const SCALE_TOKENS_SOURCE = readFileSync(
  new URL("../styles/tokens.scale.css", import.meta.url),
  "utf8",
);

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

const ancestorsWithin = (element: Element, boundary: Element): Element[] => {
  const chain: Element[] = [];
  let current: Element | null = element;
  while (current !== null) {
    chain.push(current);
    if (current === boundary) break;
    current = current.parentElement;
  }
  return chain;
};

const hasSafeAreaToken = (element: Element): boolean => {
  const className = element.getAttribute("class") ?? "";
  const style = element.getAttribute("style") ?? "";
  const surface = `${className} ${style}`;
  return surface.includes("safe-area-inset-bottom") || surface.includes("--nav-bottom");
};

const hasBottomPadding = (element: Element): boolean => {
  const className = element.getAttribute("class") ?? "";
  const style = element.getAttribute("style") ?? "";
  return /(?:^|\s|:)pb-/.test(className) || /padding-bottom/i.test(`${className} ${style}`);
};

describe("mobile shell", () => {
  test("retires the mobile header from the shell path", () => {
    const source = readFileSync(MOBILE_SHELL_SOURCE, "utf8");

    expect(source.includes("mobile-header") || source.includes("MobileHeader")).toBe(false);
    expect(source.includes("HeaderNavSheet")).toBe(false);
  });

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

  test("draws the four-slot capsule and the right menu button in order", async () => {
    const shellModules = await loadShellModules();
    const view = mountShell(shellModules, "/portfolio");
    const mobile = mobileShellOf(view);
    const nav = within(mobile).getByRole("navigation", { name: "Primary" });
    const root = nav.closest<HTMLElement>("[data-mobile-nav-root]");
    expect(root).not.toBeNull();

    expect(root!.className).toContain("z-(--z-nav)");
    expect(root!.className).not.toContain("z-(--z-bar)");
    expect(root!.className).toContain("bg-transparent");
    expect(root!.className).toContain("items-center");
    expect(root!.className).toContain("gap-(--nav-gap)");
    expect(nav.className).toContain("bg-transparent");

    const controls = controlsOf(root!);
    expect(controls).toHaveLength(5);

    const [wallet, alerts, settings, home, menu] = controls;
    expect(controls.map(controlName)).toEqual(["Wallet", "Alerts", "Settings", "Home", "Menu"]);

    expect(wallet!.tagName).toBe("BUTTON");
    expect(controlName(wallet!)).toMatch(/wallet/i);

    expect(alerts!.getAttribute("href")).toBe("/alerts");
    expect(controlName(alerts!)).toContain("Alerts");

    expect(settings!.getAttribute("href")).toBe("/settings");
    expect(controlName(settings!)).toContain("Settings");

    expect(home!.tagName).toBe("A");
    expect(home!.getAttribute("href")).toBe(defaultInstrumentPath());
    expect(controlName(home!)).toContain("Home");

    expect(menu!.tagName).toBe("BUTTON");
    expect(controlName(menu!)).toMatch(/menu/i);
    expect(menu!.getAttribute("aria-haspopup")).toBe("dialog");
    expect(controls.at(-1)).toBe(menu);
    expect(menu!.className).toContain("size-(--nav-h)");
    expect(menu!.className).toContain("rounded-full");

    const capsule = nav.firstElementChild as HTMLElement;
    expect(menu!.parentElement).toBe(root);
    expect(nav.contains(menu!)).toBe(false);
    expect(capsule.contains(menu!)).toBe(false);
    expect(capsule.querySelectorAll("a[href], button")).toHaveLength(4);
    expect(within(capsule).queryByRole("button", { name: /menu/i })).toBeNull();

    expect(within(nav).queryByRole("link", { name: /^Trade$/ })).toBeNull();
    expect(within(nav).queryByRole("link", { name: /^Portfolio$/ })).toBeNull();

    fireEvent.click(menu!);
    const menuPanel = view.getByRole("dialog");
    expect(
      within(menuPanel)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual(NAV_ROUTES.map((route) => route.path));
  });

  test("marks Home active on the default route and the menu on feature routes", async () => {
    const shellModules = await loadShellModules();

    for (const pathname of ["/", "/trade/BTC"]) {
      const view = mountShell(shellModules, pathname);
      const nav = within(mobileShellOf(view)).getByRole("navigation", { name: "Primary" });
      expect(within(nav).getByRole("link", { name: "Home" }).getAttribute("aria-current")).toBe(
        "page",
      );
      cleanup();
    }

    const view = mountShell(shellModules, "/portfolio");
    const mobile = mobileShellOf(view);
    const nav = within(mobile).getByRole("navigation", { name: "Primary" });

    expect(within(nav).getByRole("link", { name: "Home" }).hasAttribute("aria-current")).toBe(
      false,
    );
    const menu = within(mobile).getByRole("button", { name: /menu/i });
    expect(Object.hasOwn(menu.dataset, "active")).toBe(true);
    expect(within(nav).queryByRole("button", { name: /menu/i })).toBeNull();
    expect(view.container.querySelectorAll('[aria-current="page"]')).toHaveLength(0);

    expect(view.container.querySelectorAll('[aria-label="Open navigation"]')).toHaveLength(0);
    expect(view.container.querySelectorAll('[aria-label="Reset layout"]')).toHaveLength(0);
    expect(view.container.querySelectorAll('button[aria-label="Alerts"]')).toHaveLength(0);
    expect(view.container.querySelectorAll('button[aria-label="Settings"]')).toHaveLength(0);
    expect(mobile.querySelectorAll("[data-header-cta]")).toHaveLength(0);
  });

  test("reserves the fixed nav inside the unified trade scroller", () => {
    const source = readFileSync(MOBILE_TRADE_SOURCE, "utf8");
    const frame = readFileSync(
      new URL("../components/mobile/mobile-page-frame.tsx", import.meta.url),
      "utf8",
    );

    expect(source).toContain('data-mobile-scroll=""');
    expect(source).toContain("MOBILE_SCROLL_PAD_CLASS");
    expect(frame).toContain(
      "pb-[calc(var(--nav-h)+var(--float-inset)+env(safe-area-inset-bottom)+1rem)]",
    );
    expect(source).toContain("overflow-y-auto");
    expect(source).toContain("--action-h");
  });

  test("keeps content clear of the safe area and the tab bar", async () => {
    const shellModules = await loadShellModules();
    const view = mountShell(shellModules, "/portfolio");
    const mobile = mobileShellOf(view);

    const tab = within(mobile).getByRole("link", { name: "Home" });
    expect(ancestorsWithin(tab, mobile).some(hasSafeAreaToken)).toBe(true);
    expect(SCALE_TOKENS_SOURCE).toContain(
      "--nav-bottom: calc(env(safe-area-inset-bottom) + var(--float-inset));",
    );

    const main = view.getByRole("main");
    expect(ancestorsWithin(main, mobile).some(hasBottomPadding)).toBe(true);
  });
});
