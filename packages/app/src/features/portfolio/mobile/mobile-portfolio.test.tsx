/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { createElement } from "react";
import { MemoryRouter, Route, Routes } from "react-router";

import { stubFetch } from "@/test/fixtures";
import { useAuthStore } from "@/stores/use-auth-store";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import { stubModule, type ModuleStubScope } from "../../../../test/isolate";

import * as formFactorModule from "@/lib/form-factor";
import * as portfolioViewModule from "@/features/portfolio/components/portfolio-view";
import * as whaleViewModule from "@/features/portfolio/components/portfolio-whale-view";
import * as positionsModule from "@/features/trade/mobile/mobile-positions-panel";
import * as connectWalletModule from "@/components/connect-wallet-loader";
import * as effectiveAddressModule from "@/hooks/use-effective-address";
import * as portfolioDataModule from "@/features/portfolio/hooks/use-portfolio-data";
import * as userDataModule from "@/features/trade/hooks/use-user-data";
import { CHART_FRAME } from "@/features/portfolio/components/portfolio-chart-skeleton";

type FormFactor = "compact" | "medium" | "expanded";

interface QueryState {
  data: undefined;
  isLoading: boolean;
  isPending?: boolean | undefined;
  fetchStatus?: string | undefined;
  isError: boolean;
  refetch: () => Promise<void>;
}

const OWN = "0x0000000000000000000000000000000000000001";
const WHALE = "0x0000000000000000000000000000000000000002";

const idleQuery = (): QueryState => ({
  data: undefined,
  isLoading: false,
  isError: false,
  refetch: async () => undefined,
});

let formFactor: FormFactor = "compact";
let ownAddress: string | undefined;
let queryState = idleQuery();
let positionMounts: Array<string | undefined> = [];
let walletMounts: string[] = [];
let warmCalls: number;
let streamAddresses: Array<string | undefined> = [];
let scopes: ModuleStubScope[] = [];

const realFetch = globalThis.fetch;

function MobilePositionsProbe({ readOnlyAddress }: { readOnlyAddress?: string | undefined }) {
  positionMounts.push(readOnlyAddress);
  return createElement("div", {
    "data-testid": "mobile-positions",
    "data-read-only": readOnlyAddress ?? "own",
  });
}

beforeAll(() => {
  scopes = [
    stubModule(formFactorModule, () => ({ useFormFactor: () => formFactor })),
    stubModule(portfolioViewModule, () => ({
      PortfolioView: () => createElement("div", { "data-testid": "desktop-portfolio" }),
    })),
    stubModule(whaleViewModule, () => ({
      PortfolioWhaleView: ({ address }: { address: string }) =>
        createElement("div", { "data-testid": "desktop-whale", "data-address": address }),
    })),
    stubModule(positionsModule, () => ({ MobilePositionsPanel: MobilePositionsProbe })),
    stubModule(connectWalletModule, () => ({
      ConnectWalletMount: ({ mountKey }: { mountKey: string }) => {
        walletMounts.push(mountKey);
        return null;
      },
      warmConnectDialog: () => {
        warmCalls += 1;
      },
    })),
    stubModule(effectiveAddressModule, () => ({
      useOwnAddress: () => ownAddress,
      useWhaleAddress: () => undefined,
      useIsSigningDisabled: () => false,
    })),
    stubModule(portfolioDataModule, () => ({
      usePortfolio: () => queryState,
      useUserVaultEquities: () => queryState,
      useWhalePortfolio: () => queryState,
      useWhaleVaultEquities: () => queryState,
      useWhaleClearinghouseState: () => queryState,
      useWhaleSpotClearinghouseState: () => queryState,
      useWhaleStreamBridge: (address?: string) => {
        streamAddresses.push(address);
      },
    })),
    stubModule(userDataModule, () => ({
      useClearinghouseState: () => queryState,
      useSpotClearinghouseState: () => queryState,
    })),
  ];
});

const { PortfolioPage } = await import("@/pages/portfolio");
const { WhaleDetailPage } = await import("@/pages/whale-detail");

beforeEach(() => {
  formFactor = "compact";
  ownAddress = undefined;
  queryState = idleQuery();
  positionMounts = [];
  walletMounts = [];
  warmCalls = 0;
  streamAddresses = [];
  useAuthStore.setState({ token: null, isAuthenticated: false });
  stubFetch({});
});

afterEach(() => {
  cleanup();
  globalThis.fetch = realFetch;
  useAuthStore.setState({ token: null, isAuthenticated: false });
});

afterAll(() => {
  for (const scope of scopes.splice(0)) scope.restore();
});

const renderPortfolio = () =>
  renderDom(createElement(MemoryRouter, null, createElement(PortfolioPage)));

const renderWhale = (address: string) =>
  renderDom(
    createElement(
      MemoryRouter,
      { initialEntries: [`/whales/${address}`] },
      createElement(
        Routes,
        null,
        createElement(Route, {
          path: "/whales/:address",
          element: createElement(WhaleDetailPage),
        }),
      ),
    ),
  );

describe("mobile portfolio", () => {
  test("compact paints the stack with one wallet mount and the shared empty states", () => {
    const view = renderPortfolio();

    expect(view.getByTestId("mobile-portfolio-page")).toBeDefined();
    expect(view.getByRole("heading", { level: 1, name: "Portfolio" })).toBeDefined();
    expect(view.queryByRole("heading", { name: "Overview" })).toBeNull();
    expect(view.queryByTestId("desktop-portfolio")).toBeNull();
    expect(view.getByTestId("mobile-positions").dataset.readOnly).toBe("own");
    expect(positionMounts).toEqual([undefined]);
    expect(walletMounts).toEqual(["portfolio-positions"]);

    const text = view.container.textContent ?? "";
    expect(text).toContain("Connect your wallet to see your portfolio.");
    expect(text).toContain("No PnL history");
  });

  test("loading keeps the shared summary and chart regions busy", () => {
    ownAddress = OWN;
    useAuthStore.setState({ token: "test-token", isAuthenticated: true });
    queryState = { ...idleQuery(), isLoading: true };

    const view = renderPortfolio();

    expect(view.getByTestId("mobile-portfolio-page")).toBeDefined();
    expect(view.getByLabelText("Portfolio summary").getAttribute("aria-busy")).toBe("true");
    const pnl = view.getByLabelText("Portfolio PnL");
    expect(pnl.getAttribute("aria-busy")).toBe("true");
    const header = pnl.querySelector<HTMLElement>(":scope > div");
    expect(header?.className).toContain("flex-wrap");
    expect(header?.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(4);
    const frame = [...pnl.querySelectorAll<HTMLElement>(":scope > div")].find(
      (node) => node.className === CHART_FRAME,
    );
    expect(frame).toBeDefined();
    expect(frame?.querySelector('[data-slot="skeleton"]')?.className).toContain("h-full");
    expect(positionMounts).toHaveLength(1);
  });

  test("pending queries without isLoading keep the summary and PnL loading", () => {
    ownAddress = OWN;
    useAuthStore.setState({ token: "test-token", isAuthenticated: true });
    queryState = { ...idleQuery(), isPending: true, fetchStatus: "fetching" };

    const view = renderPortfolio();

    expect(view.getByLabelText("Portfolio summary").getAttribute("aria-busy")).toBe("true");
    expect(view.getByLabelText("Portfolio PnL").getAttribute("aria-busy")).toBe("true");
    expect(view.container.textContent).not.toContain("No PnL history");
  });

  test("the portfolio sign-in CTA warms the connect dialog on pointer contact", () => {
    ownAddress = OWN;
    useAuthStore.setState({ token: null, isAuthenticated: false });

    const view = renderPortfolio();
    const signIn = view.getByRole("button", { name: "Sign In" });
    fireEvent.pointerDown(signIn);

    expect(warmCalls).toBe(1);
  });

  test("the mobile alerts signed-out CTA warms the connect dialog on pointer contact", async () => {
    const { AlertsSignedOutView } = await import("@/features/alerts/components/alerts-page-states");
    const view = renderDom(createElement(AlertsSignedOutView, { mobile: true }));
    const signIn = view.getByRole("button", { name: "Sign In" });
    fireEvent.pointerDown(signIn);

    expect(warmCalls).toBe(1);
  });

  test("expanded keeps the desktop view and never mounts the mobile stack", () => {
    formFactor = "expanded";

    const view = renderPortfolio();

    expect(view.getByTestId("desktop-portfolio")).toBeDefined();
    expect(view.queryByTestId("mobile-portfolio-page")).toBeNull();
    expect(positionMounts).toHaveLength(0);
    expect(walletMounts).toHaveLength(0);
  });
});

describe("mobile whale detail", () => {
  test("compact paints the address header and the read-only account stack", () => {
    queryState = { ...idleQuery(), isLoading: true };

    const view = renderWhale(WHALE);

    expect(view.getByTestId("mobile-whale-detail-page")).toBeDefined();
    expect(view.getByRole("heading", { level: 1, name: "Whale portfolio" })).toBeDefined();
    expect(view.queryByTestId("desktop-whale")).toBeNull();
    expect(view.getByText("0x0000…0002")).toBeDefined();
    expect(view.getByLabelText("Whale account").className).not.toContain("border-border");
    const readOnly = view.getByText("Read only");
    expect(readOnly).toBeDefined();
    expect(readOnly.className).not.toContain("border-border");
    expect(positionMounts).toEqual([WHALE]);
    expect(view.getByTestId("mobile-positions").dataset.readOnly).toBe(WHALE);
    expect(streamAddresses).toEqual([WHALE]);
    expect(view.getByLabelText("Portfolio summary").getAttribute("aria-busy")).toBe("true");
  });

  test("expanded keeps the desktop whale view and the single stream bridge", () => {
    formFactor = "expanded";

    const view = renderWhale(WHALE);

    expect(view.getByTestId("desktop-whale").dataset.address).toBe(WHALE);
    expect(view.queryByTestId("mobile-whale-detail-page")).toBeNull();
    expect(positionMounts).toHaveLength(0);
    expect(streamAddresses).toEqual([WHALE]);
  });
});
