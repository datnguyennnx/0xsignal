/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { createElement, type ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { waitFor } from "@testing-library/react";

import * as walletProviderModule from "@/components/wallet-provider";
import * as connectWalletDialogModule from "@/components/connect-wallet-dialog";
import * as connectWalletLoaderModule from "@/components/connect-wallet-loader";
import * as positionManagementModule from "@/features/trade/components/position-management";
import * as portfolioOverviewModule from "@/features/portfolio/components/portfolio-overview";
import * as effectiveAddressModule from "@/hooks/use-effective-address";

import { stubFetch } from "../../../test/fixtures";
import { stubModule } from "../../../../test/isolate";

let positionMounts = 0;
let ownAddress: string | undefined;
const realFetch = globalThis.fetch;

const stubs: Array<ReturnType<typeof stubModule>> = [];

type ConnectWalletKey = Parameters<
  typeof connectWalletLoaderModule.ConnectWalletMount
>[0]["mountKey"];

function ConnectDialogStub({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return open
    ? createElement(
        "div",
        { "data-connect-dialog": "" },
        createElement(
          "button",
          {
            type: "button",
            onClick: () => {
              onOpenChange(false);
            },
          },
          "dismiss",
        ),
      )
    : null;
}

beforeAll(() => {
  stubs.push(
    stubModule(walletProviderModule, () => ({
      WalletProvider: ({ children }: { children: ReactNode }) => children,
      useWalletAvailable: () => false,
      useWalletConnection: () => ({ address: undefined, isConnected: false, disconnect: () => {} }),
    })),
    stubModule(connectWalletDialogModule, () => ({
      ConnectWalletDialog: ConnectDialogStub,
    })),
    stubModule(connectWalletLoaderModule, () => ({
      warmConnectDialog: () => {},
      openConnectWallet: (key: ConnectWalletKey) => {
        useAppStore.getState().openConnectWallet(key);
      },
      ConnectWalletMount: ({ mountKey }: { mountKey: ConnectWalletKey }) => {
        const open = useAppStore((state) => state.connectWalletOpen[mountKey] ?? false);
        return createElement(ConnectDialogStub, {
          open,
          onOpenChange: (next: boolean) => {
            if (!next) useAppStore.getState().closeConnectWallet(mountKey);
          },
        });
      },
    })),
    stubModule(positionManagementModule, () => ({
      PositionManagement: () => {
        positionMounts += 1;
        return null;
      },
    })),
    stubModule(portfolioOverviewModule, () => ({
      PortfolioOverview: () => createElement("div", null, "portfolio overview"),
    })),
    stubModule(effectiveAddressModule, () => ({
      useOwnAddress: () => ownAddress,
      useWhaleAddress: () => undefined,
      useIsSigningDisabled: () => false,
    })),
  );
});

const { PortfolioView } = await import("./portfolio-view");
const { useAppStore } = await import("@/stores/use-app-store");
const { useAuthStore } = await import("@/stores/use-auth-store");
const { cleanup, fireEvent, renderDom } = await import("../../../../test/render");

function renderView() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderDom(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(MemoryRouter, null, createElement(PortfolioView)),
    ),
  );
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
  for (const stub of stubs) stub.restore();
});

describe("PortfolioView without a wallet", () => {
  test("keeps the positions panel, its balances copy, and mounts one connect dialog", async () => {
    ownAddress = undefined;
    useAuthStore.setState({ token: null, isAuthenticated: false });
    const view = renderView();

    const panel = view.container.querySelector('[data-role="card"][data-radius="panel"]');
    expect(panel).not.toBeNull();

    const text = view.container.textContent ?? "";
    expect(text).toContain("Connect your wallet to see your balances.");
    expect(text).not.toContain("Connect your wallet to see your portfolio.");

    const connect = [...view.container.querySelectorAll("button")].find(
      (node) => node.textContent?.trim() === "Connect Wallet",
    );
    expect(connect).toBeDefined();
    expect(view.container.querySelectorAll("[data-connect-dialog]")).toHaveLength(0);

    fireEvent.click(connect as HTMLButtonElement);
    await waitFor(() => {
      expect(view.container.querySelectorAll("[data-connect-dialog]")).toHaveLength(1);
    });

    fireEvent.click(view.getByText("dismiss"));
    await waitFor(() => {
      expect(view.container.querySelectorAll("[data-connect-dialog]")).toHaveLength(0);
    });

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
