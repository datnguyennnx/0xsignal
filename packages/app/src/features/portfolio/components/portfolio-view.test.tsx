/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterAll, afterEach, describe, expect, mock, test } from "bun:test";
import { createElement, type ReactNode } from "react";
import { MemoryRouter } from "react-router";

import { stubFetch } from "../../../test/fixtures";

let positionMounts = 0;
let ownAddress: string | undefined;
const realFetch = globalThis.fetch;

mock.module("@/components/wallet-provider", () => ({
  WalletProvider: ({ children }: { children: ReactNode }) => children,
}));

mock.module("@/features/trade/components/position-management", () => ({
  PositionManagement: () => {
    positionMounts += 1;
    return null;
  },
}));

mock.module("@/features/portfolio/components/portfolio-overview", () => ({
  PortfolioOverview: () => createElement("div", null, "portfolio overview"),
}));

mock.module("@/hooks/use-effective-address", () => ({
  useOwnAddress: () => ownAddress,
  useWhaleAddress: () => undefined,
  useIsSigningDisabled: () => false,
}));

const { PortfolioView } = await import("./portfolio-view");
const { useAppStore } = await import("@/stores/use-app-store");
const { useAuthStore } = await import("@/stores/use-auth-store");
const { cleanup, fireEvent, renderDom } = await import("../../../../test/render");

function renderView() {
  return renderDom(createElement(MemoryRouter, null, createElement(PortfolioView)));
}

afterEach(() => {
  positionMounts = 0;
  ownAddress = undefined;
  globalThis.fetch = realFetch;
  useAuthStore.setState({ token: null, isAuthenticated: false });
  cleanup();
  useAppStore.setState({ connectWalletOpen: {} });
});
afterAll(() => {
  mock.restore();
});

describe("PortfolioView without a wallet", () => {
  test("keeps the positions panel, its balances copy, and a working connect action", () => {
    ownAddress = undefined;
    useAuthStore.setState({ token: null, isAuthenticated: false });
    const view = renderView();

    const panel = view.container.querySelector('[data-tier="content"][data-radius="panel"]');
    expect(panel).not.toBeNull();

    const text = view.container.textContent ?? "";
    expect(text).toContain("Connect your wallet to see your balances.");
    expect(text).not.toContain("Connect your wallet to see your portfolio.");

    const connect = [...view.container.querySelectorAll("button")].find(
      (node) => node.textContent?.trim() === "Connect Wallet",
    );
    expect(connect).toBeDefined();
    expect(useAppStore.getState().connectWalletOpen["portfolio-positions"] ?? false).toBe(false);

    fireEvent.click(connect as HTMLButtonElement);
    expect(useAppStore.getState().connectWalletOpen["portfolio-positions"]).toBe(true);

    expect(positionMounts).toBe(0);
  });
});

describe("PortfolioView with an anonymous wallet", () => {
  test("asks for sign-in instead of mounting the positions stack", () => {
    ownAddress = "0x0000000000000000000000000000000000000001";
    useAuthStore.setState({ token: null, isAuthenticated: false });
    const calls = stubFetch({});

    const view = renderView();

    const text = view.container.textContent ?? "";
    expect(text).toContain("Sign in to view your positions");
    expect(text).not.toContain("Connect your wallet to see your balances.");
    expect(positionMounts).toBe(0);
    expect(calls.filter((call) => call.url.includes("/api/user"))).toHaveLength(0);
  });
});

describe("PortfolioView with a signed-in wallet", () => {
  test("mounts the connected positions stack", () => {
    ownAddress = "0x0000000000000000000000000000000000000001";
    useAuthStore.setState({ token: "test-token", isAuthenticated: true });

    renderView();

    expect(positionMounts).toBe(1);
  });
});
