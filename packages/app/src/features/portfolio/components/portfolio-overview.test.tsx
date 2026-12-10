/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterAll, afterEach, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { Window } from "happy-dom";
import { createElement } from "react";
import { MemoryRouter } from "react-router";

import { stubFetch } from "../../../test/fixtures";
import { captureGlobals, stubModule } from "../../../../test/isolate";
import { queryKeys } from "@/lib/query-keys";
import * as preloadPnlChartModule from "@/features/portfolio/lib/preload-pnl-chart";
import { getClearinghouseStatePublic } from "@/services/hl-rest-client";

const restoreGlobals = captureGlobals(["window", "document", "navigator"]);

function ensureDom(): void {
  if ("document" in globalThis) return;
  const window = new Window({ url: "http://localhost/" });
  for (const [name, value] of [
    ["window", window],
    ["document", window.document],
    ["navigator", window.navigator],
  ] as const) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
}

const noQuery = () => ({
  data: undefined,
  isLoading: false,
  isError: false,
  refetch: async () => undefined,
});

let chartLoads = 0;
let ownAddress: string | undefined;
const realFetch = globalThis.fetch;

let effectiveAddress: ReturnType<typeof stubModule>;
let portfolioData: ReturnType<typeof stubModule>;
let userData: ReturnType<typeof stubModule>;
let preloadPnlChart: ReturnType<typeof spyOn>;

beforeAll(async () => {
  ensureDom();

  effectiveAddress = stubModule(await import("@/hooks/use-effective-address"), () => ({
    useOwnAddress: () => ownAddress,
    useWhaleAddress: () => undefined,
    useIsSigningDisabled: () => false,
  }));

  portfolioData = stubModule(await import("@/features/portfolio/hooks/use-portfolio-data"), () => ({
    usePortfolio: noQuery,
    useWhalePortfolio: noQuery,
    useUserVaultEquities: noQuery,
    useWhaleClearinghouseState: noQuery,
    useWhaleSpotClearinghouseState: noQuery,
    useWhaleVaultEquities: noQuery,
    isOwnAccountQueryEnabled: (
      enabled: boolean,
      ownAddress: string | undefined,
      isAuthenticated: boolean,
    ) => enabled && isAuthenticated && ownAddress !== undefined,
    whaleClearinghouseStateQuery: (address?: string) => ({
      queryKey: queryKeys.whales.clearinghouseState(address ?? ""),
      queryFn: () => getClearinghouseStatePublic(address ?? ""),
      enabled: address !== undefined && address !== "",
      staleTime: 10 * 1000,
      refetchOnWindowFocus: false,
    }),
  }));

  userData = stubModule(await import("@/features/trade/hooks/use-user-data"), () => ({
    useClearinghouseState: noQuery,
    useSpotClearinghouseState: noQuery,
  }));

  preloadPnlChart = spyOn(preloadPnlChartModule, "preloadPnlChart").mockImplementation(() => {
    chartLoads += 1;
    return Promise.resolve({
      PortfolioPnLChart: () => null,
    } as unknown as typeof import("@/features/portfolio/components/portfolio-pnl-chart"));
  });
});

const { PortfolioOverview } = await import("./portfolio-overview");
const { useAuthStore } = await import("@/stores/use-auth-store");
const { cleanup, renderDom } = await import("../../../../test/render");

afterEach(() => {
  chartLoads = 0;
  ownAddress = undefined;
  globalThis.fetch = realFetch;
  useAuthStore.setState({ token: null, isAuthenticated: false });
  cleanup();
});
afterAll(() => {
  effectiveAddress?.restore();
  portfolioData?.restore();
  userData?.restore();
  preloadPnlChart?.mockRestore();
  restoreGlobals();
});

describe("PortfolioOverview without a wallet", () => {
  test("paints both cards and the PnL empty copy before the chart chunk is requested", () => {
    ownAddress = undefined;
    useAuthStore.setState({ token: null, isAuthenticated: false });
    const view = renderDom(createElement(MemoryRouter, null, createElement(PortfolioOverview)));

    const text = view.container.textContent ?? "";
    expect(text).toContain("Connect your wallet to see your portfolio.");
    expect(text).toContain("No PnL history");
    expect(text).toContain("Connect your wallet to see your PnL history.");

    expect(chartLoads).toBe(0);
  });
});

describe("PortfolioOverview with an anonymous wallet", () => {
  test("asks for sign-in instead of painting a first-use portfolio", () => {
    ownAddress = "0x0000000000000000000000000000000000000001";
    useAuthStore.setState({ token: null, isAuthenticated: false });
    const calls = stubFetch({});

    const view = renderDom(createElement(MemoryRouter, null, createElement(PortfolioOverview)));

    const text = view.container.textContent ?? "";
    expect(text).toContain("Sign in to view your portfolio");
    expect(text).not.toContain("No portfolio yet");
    expect(calls.filter((call) => call.url.includes("/api/user"))).toHaveLength(0);
  });
});
