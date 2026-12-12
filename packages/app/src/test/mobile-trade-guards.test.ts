/// <reference types="bun-types" />
import "../../test/setup";

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, waitFor, within } from "@testing-library/react";
import { Fragment, createElement, useEffect } from "react";
import { MemoryRouter, useLocation } from "react-router";
import type { OpenOrder } from "@0xsignal/shared";

import type { MarketPrice } from "@/services/api";
import type { DisplayOrderbookLevel, OrderbookData } from "@/core/utils/hyperliquid";
import { MobileAssetDetail } from "@/features/asset-detail/mobile/mobile-asset-detail";
import type { PositionRow } from "@/features/trade/components/positions-table";
import { MobileShell } from "@/layouts/mobile/mobile-shell";
import { market, stubFetch } from "@/test/fixtures";
import { useAppStore } from "@/stores/use-app-store";
import { useAuthStore } from "@/stores/use-auth-store";
import { useMarketDataStore } from "@/stores/use-market-data-store";
import { useTradeUIStore } from "@/stores/use-trade-ui-store";
import type { TradeTick } from "@/features/trade/lib/trade-tick";
import { cleanup, renderDom } from "../../test/render";
import { stubModule, type ModuleStubScope } from "../../test/isolate";

import * as chartModule from "@/features/asset-detail/mobile/mobile-chart-panel";
import * as fundingCountdownModule from "@/features/asset-detail/hooks/use-funding-countdown";
import * as sidePanelModule from "@/components/app-side-panel";
import * as connectWalletModule from "@/components/connect-wallet-loader";
import * as effectiveAddressModule from "@/hooks/use-effective-address";
import * as userFundingModule from "@/hooks/use-user-funding";
import * as portfolioModule from "@/features/portfolio/hooks/use-portfolio-data";
import * as actionsModule from "@/features/trade/hooks/use-position-actions";
import * as dataModule from "@/features/trade/hooks/use-position-management-data";
import * as metaModule from "@/features/trade/hooks/use-hyperliquid-meta";
import * as balancesModule from "@/features/trade/hooks/use-user-balances";
import * as userDataModule from "@/features/trade/hooks/use-user-data";
import * as tradeListModule from "@/features/trade/hooks/use-trade-list";
import * as liveAssetCtxModule from "@/features/trade/hooks/use-live-asset-ctx";
import * as allMidsModule from "@/features/trade/hooks/use-all-mids";
import * as annotationModule from "@/features/trade/hooks/use-trade-annotation";
import * as visibleAssetCtxModule from "@/features/trade/hooks/use-visible-asset-ctx";
import * as visibleCoinWindowModule from "@/features/trade/hooks/use-visible-coin-window";
import * as orderbookHookModule from "@/features/trade/hooks/use-hyperliquid-orderbook";
import * as placeOrderModule from "@/features/trade/hooks/use-place-order";
import * as adjustLeverageMutationModule from "@/features/trade/hooks/use-adjust-leverage-mutation";
import * as marginModeMutationModule from "@/features/trade/hooks/use-margin-mode-mutation";

const SRC_ROOT = fileURLToPath(new URL("..", import.meta.url));
const noop = (): void => undefined;
const OWN = "0x0000000000000000000000000000000000000001";

const PRICE: MarketPrice = {
  symbol: "BTC",
  quote: {
    price: 100,
    change24h: 1,
    volume24h: 1_000_000,
    openInterest: 1_000_000,
    funding: 0,
    markPx: 100,
    midPx: 100,
    prevDayPx: 99,
  },
  price: 100,
  change24h: 1,
  volume24h: 1_000_000,
  openInterest: 1_000_000,
  funding: 0,
  markPx: 100,
  midPx: 100,
  prevDayPx: 99,
  timestamp: new Date("2026-01-02T00:00:00Z"),
};

const level = (price: number, size: number, total: number): DisplayOrderbookLevel => ({
  price,
  size,
  total,
});

const DEEP_BOOK: OrderbookData = {
  asks: Array.from({ length: 6 }, (_, index) => level(102 + index, 1 + index, 7 + index)),
  bids: Array.from({ length: 6 }, (_, index) => level(98 - index, 2 + index, 5 + index)),
  spread: 4,
  spreadPercent: (4 / 98) * 100,
  midPrice: 100,
};

const TRADE_TAPE: TradeTick[] = [
  {
    px: 123.45,
    sz: 0.5,
    time: Date.UTC(2026, 0, 2, 13, 45, 7),
    side: "buy",
    hash: "0xfeed",
    tid: 1,
  },
];

const POSITIONS: PositionRow[] = [
  {
    position: {
      coin: "BTC",
      szi: "10",
      entryPx: "24000",
      positionValue: "25000",
      liquidationPx: "20000",
      marginUsed: "1000",
      unrealizedPnl: "1000",
      returnOnEquity: "0.1",
      cumFunding: { sinceOpen: "0" },
      leverage: { type: "cross", value: 10 },
    },
  },
];

const BASE_ORDER: OpenOrder = {
  coin: "BTC",
  side: "B",
  sz: "0.1",
  limitPx: "0",
  oid: 1,
  timestamp: 1_700_000_000_000,
  origSz: "0.1",
  orderType: "Stop Market",
  triggerCondition: "",
  triggerPx: "90",
  isTrigger: true,
  isPositionTpsl: true,
  reduceOnly: true,
  cloid: null,
};

const OPEN_ORDERS: OpenOrder[] = [
  {
    ...BASE_ORDER,
    oid: 4,
    orderType: "Limit",
    triggerPx: "",
    isTrigger: false,
    isPositionTpsl: false,
    reduceOnly: false,
    limitPx: "62000",
  },
];

const CH_DATA = {
  marginSummary: {
    accountValue: "10000",
    totalNtlPos: "0",
    totalRawUsd: "10000",
    totalMarginUsed: "0",
  },
  withdrawable: "10000",
  assetPositions: [],
};

const SPOT_DATA = { balances: [{ coin: "USDC", total: "10000", hold: "0" }] };
const emptyQuery = () => ({
  data: [],
  isLoading: false,
  isPending: false,
  isError: false,
  refetch: noop,
});

const balanceView = () => ({
  positions: POSITIONS,
  marginSummary: {
    accountValue: "9000",
    totalNtlPos: "18000",
    totalRawUsd: "9000",
    totalMarginUsed: "4500",
  },
  usdcTotalBalance: 9000,
  usdcAvailableBalance: 8000,
  totalUnrealizedPnl: 1500,
  effectiveAccountTotal: 9000,
  effectiveAvailableBalance: 8000,
  balanceCount: 2,
  positionsCount: 1,
  isChLoading: false,
  state: { status: "ready" as const, data: {}, stale: false },
  refetch: noop,
});

const EMPTY_REF = { current: null };
const marketWindow = () => ({
  onScroll: noop,
  scrollRef: EMPTY_REF,
  firstRowRef: EMPTY_REF,
  rowHeight: 44,
  range: { start: 0, end: 2, topSpacer: 0, bottomSpacer: 0 },
  resetScroll: noop,
  visibleCoins: [],
});

let chartMounts = 0;
let walletMounts: string[] = [];
let ownAddress: string | undefined;
let scopes: ModuleStubScope[] = [];
const realFetch = globalThis.fetch;

function ChartStub({ mode }: { readonly mode?: "root" | "detail" | undefined }) {
  useEffect(() => {
    chartMounts += 1;
  }, []);
  const height = mode === "detail" ? "focus" : "standard";
  return createElement("div", {
    "data-mobile-chart": "",
    "data-chart-mode": mode,
    "data-chart-height": height,
  });
}

function WalletMountMarker({ mountKey }: { readonly mountKey: string }) {
  walletMounts.push(mountKey);
  return createElement("div", { "data-testid": "wallet-mount", "data-mount-key": mountKey });
}

function LocationProbe() {
  const location = useLocation();
  return createElement(
    "output",
    { "data-testid": "location" },
    `${location.pathname}${location.search}`,
  );
}

function installStubs(): void {
  scopes = [
    stubModule(chartModule, () => ({ MobileChartPanel: ChartStub })),
    stubModule(fundingCountdownModule, () => ({
      useNextFundingTime: () => null,
      useFundingCountdown: () => "--:--:--",
    })),
    stubModule(orderbookHookModule, () => ({
      useHyperliquidOrderbook: () => ({ orderbook: DEEP_BOOK, error: null, retry: noop }),
    })),
    stubModule(tradeListModule, () => ({
      useTradeList: () => ({
        data: { assets: [market()] },
        state: { status: "ready" as const, data: { assets: [market()] }, stale: false },
        refetch: noop,
        error: null,
        dataUpdatedAt: 1,
      }),
    })),
    stubModule(liveAssetCtxModule, () => ({ useLiveAssetCtx: () => undefined })),
    stubModule(allMidsModule, () => ({
      useLiveMidPrice: () => PRICE.price,
      reportAllMidsError: noop,
    })),
    stubModule(annotationModule, () => ({
      useTradeAnnotation: () => ({
        data: { displayName: "Bitcoin", description: "Bitcoin perpetual" },
      }),
    })),
    stubModule(visibleAssetCtxModule, () => ({ useVisibleAssetCtx: () => undefined })),
    stubModule(visibleCoinWindowModule, () => ({ useVisibleCoinWindow: marketWindow })),
    stubModule(metaModule, () => ({
      useHyperliquidMeta: () => ({
        meta: [],
        state: { status: "ready" as const, data: [], stale: false },
        refetch: noop,
        isLoading: false,
        error: null,
        getPrecision: () => ({ pxDecimals: 2, szDecimals: 4, maxLeverage: 50 }),
        getAssetIndex: () => 0,
        precisionMap: new Map(),
      }),
    })),
    stubModule(effectiveAddressModule, () => ({
      useOwnAddress: () => ownAddress,
      useWhaleAddress: () => undefined,
      useIsSigningDisabled: () => ownAddress === undefined,
    })),
    stubModule(dataModule, () => ({
      usePositionManagementData: () => ({
        readOnly: false,
        signingDisabled: ownAddress === undefined,
        positions: POSITIONS,
        isChLoading: false,
        isChError: false,
        retryPositions: noop,
        openOrdersCount: OPEN_ORDERS.length,
        isOoLoading: false,
        tabCounts: { balances: 1, positions: 1, openOrders: OPEN_ORDERS.length },
      }),
    })),
    stubModule(actionsModule, () => ({
      usePositionActions: () => ({
        handleCancelOrder: noop,
        handleCancelAllConfirm: () => true,
        handleCloseMarket: noop,
        submitCloseLimit: () => true,
        isCancelPending: false,
        isPlacePending: false,
      }),
    })),
    stubModule(balancesModule, () => ({
      useUserBalances: balanceView,
      useWhaleBalances: balanceView,
    })),
    stubModule(userDataModule, () => ({
      useClearinghouseState: () => ({ ...emptyQuery(), data: CH_DATA }),
      useSpotClearinghouseState: () => ({ ...emptyQuery(), data: SPOT_DATA }),
      useOpenOrders: () => ({ ...emptyQuery(), data: OPEN_ORDERS }),
      useHistoricalOrders: emptyQuery,
      useUserFills: emptyQuery,
    })),
    stubModule(portfolioModule, () => ({
      useWhaleClearinghouseState: emptyQuery,
      useWhaleSpotClearinghouseState: emptyQuery,
      useWhaleOpenOrders: () => ({ ...emptyQuery(), data: OPEN_ORDERS }),
      useWhaleFills: emptyQuery,
      useWhaleFunding: emptyQuery,
      useWhaleHistoricalOrders: emptyQuery,
    })),
    stubModule(userFundingModule, () => ({ useUserFunding: emptyQuery })),
    stubModule(sidePanelModule, () => ({
      useCoinContextPanel: () => ({ activeCoin: null, openCoin: noop, close: noop }),
    })),
    stubModule(connectWalletModule, () => ({ ConnectWalletMount: WalletMountMarker })),
    stubModule(placeOrderModule, () => ({
      usePlaceOrder: () => ({ mutate: noop, isPending: false }),
    })),
    stubModule(adjustLeverageMutationModule, () => ({
      useAdjustLeverageMutation: () => ({ isPending: false, confirm: noop }),
    })),
    stubModule(marginModeMutationModule, () => ({
      useMarginModeMutation: () => ({ isPending: false, confirm: noop }),
    })),
  ];
}

function renderTrade(entry = "/trade/BTC", shell = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const trade = createElement(MobileAssetDetail, {
    symbol: "BTC",
    asset: { symbol: "BTC", isSpot: false, price: PRICE },
    onRetryPrice: noop,
  });
  const content = shell
    ? createElement(MobileShell, null, trade, createElement(LocationProbe))
    : createElement(Fragment, null, trade, createElement(LocationProbe));

  return renderDom(
    createElement(
      QueryClientProvider,
      { client },
      createElement(MemoryRouter, { initialEntries: [entry] }, content),
    ),
  );
}

const mobileNav = (view: ReturnType<typeof renderDom>): HTMLElement => {
  const nav = view.container.querySelector<HTMLElement>("[data-mobile-nav]");
  if (nav === null) throw new Error("missing mobile bottom nav");
  return nav;
};

const hasTapTarget = (element: Element): boolean => {
  if (element.closest(".hit-area, .hit-frame") !== null) return true;
  return /(?:^|\s)(?:size-11|min-h-11|h-11|h-\[2\.75rem\]|h-\(--action-h\)|min-h-\[44px\]|h-\[44px\]|size-\[(?:40|44)px\])(?=\s|$)/.test(
    element.getAttribute("class") ?? "",
  );
};

const describeControl = (element: HTMLElement): string => {
  const label = element.getAttribute("aria-label");
  const slot = element.dataset.slot;
  return [
    element.tagName.toLowerCase(),
    label === null ? "" : `[aria-label="${label}"]`,
    slot === null ? "" : `[data-slot="${slot}"]`,
  ].join("");
};

interface SourceFile {
  readonly path: string;
  readonly source: string;
}

function productionMobileFiles(): SourceFile[] {
  const collect = (directory: string, prefix: string): SourceFile[] =>
    readdirSync(directory)
      .sort()
      .flatMap((entry) => {
        const absolute = join(directory, entry);
        const path = prefix === "" ? entry : `${prefix}/${entry}`;
        if (statSync(absolute).isDirectory()) return collect(absolute, path);
        if (!/\.(?:ts|tsx)$/.test(entry) || entry.includes(".test.")) return [];
        if (!path.includes("/mobile/")) return [];
        return [{ path, source: readFileSync(absolute, "utf8") }];
      });
  return collect(SRC_ROOT, "");
}

const IMPORT_SPECIFIER = /\b(?:from|import|require)\s*\(?\s*["']([^"']+)["']/g;

function desktopImports(files: readonly SourceFile[]): string[] {
  return files.flatMap((file) =>
    [...file.source.matchAll(IMPORT_SPECIFIER)].flatMap((match) => {
      const specifier = match[1];
      if (specifier === undefined) return [];
      return /(?:^@\/|^\.{1,2}\/|\/).*\/desktop(?:\/|$)/.test(specifier)
        ? [`${file.path} -> ${specifier}`]
        : [];
    }),
  );
}

beforeEach(() => {
  chartMounts = 0;
  walletMounts = [];
  ownAddress = OWN;
  useAuthStore.setState({ token: "test-token", isAuthenticated: true });
  useAppStore.setState({ connectWalletOpen: {} });
  useMarketDataStore.setState({
    allMids: { BTC: PRICE.price },
    trades: { BTC: TRADE_TAPE },
  });
  useTradeUIStore.setState({ nSigFigs: 5, orderbookView: "book" });
  stubFetch({});
  installStubs();
});

afterEach(() => {
  cleanup();
  for (const scope of scopes.splice(0)) scope.restore();
  document.querySelector("#overlay-root")?.replaceChildren();
  globalThis.fetch = realFetch;
  useAuthStore.setState({ token: null, isAuthenticated: false });
  useMarketDataStore.setState({ allMids: {}, trades: {} });
});

describe("flat trade guards", () => {
  test("the root has zero tablists and zero content material nodes", () => {
    const view = renderTrade();

    expect(view.container.querySelectorAll('[role="tablist"]').length).toBe(0);

    const materials = [...view.container.querySelectorAll<HTMLElement>("[data-material]")]
      .filter(
        (node) =>
          node.closest("[data-mobile-top-bar], [data-mobile-nav], [data-sheet]") === null &&
          node.dataset.role !== "control",
      )
      .map(
        (node) =>
          `${describeControl(node)} material=${node.dataset.material} in ${
            node.closest<HTMLElement>("[data-testid]")?.dataset.testid ?? "content"
          }`,
      );
    expect(materials).toEqual([]);

    const visibleGlass = [...view.container.querySelectorAll<HTMLElement>("[data-glass]")].filter(
      (node) => node.closest("[hidden]") === null,
    );
    expect(visibleGlass.length).toBeLessThanOrEqual(3);
  });

  test("the flat book mounts six asks and six bids without an inner scroll", () => {
    const view = renderTrade();
    const book = view.container.querySelector<HTMLElement>(
      '[data-orderbook-panel][data-layout="compact"]',
    );
    expect(book).not.toBeNull();
    expect(book!.className).toContain("overflow-hidden");

    const asks = book!.querySelectorAll('[data-book-side="ask"] [data-orderbook-row]');
    const bids = book!.querySelectorAll('[data-book-side="bid"] [data-orderbook-row]');
    expect(asks.length).toBe(6);
    expect(bids.length).toBe(6);
    expect(book!.querySelectorAll<HTMLElement>("[data-orderbook-row]").length).toBe(12);
    expect(book!.querySelector('[class*="overflow-y-auto"]')).toBeNull();
    expect(book!.querySelector('[class*="overflow-auto"]')).toBeNull();
  });

  test("no production mobile import resolves through a desktop variant", () => {
    expect(desktopImports(productionMobileFiles())).toEqual([]);

    expect(
      desktopImports([
        {
          path: "features/trade/mobile/panel.tsx",
          source: 'import { DesktopPanel } from "@/features/trade/desktop/panel";',
        },
      ]),
    ).toEqual(["features/trade/mobile/panel.tsx -> @/features/trade/desktop/panel"]);
  });

  test("every pushed view has a back affordance and hides the nav", () => {
    const views = ["account", "book", "chart", "market", "picker"] as const;
    for (const pushed of views) {
      const view = renderTrade(`/trade/BTC?view=${pushed}`, true);
      expect(view.getByTestId("mobile-trade-screen").dataset.mode).toBe(
        pushed === "chart" ? "focus" : pushed,
      );
      expect(mobileNav(view).hasAttribute("hidden")).toBe(true);
      expect(view.getByRole("button", { name: /^back$/i })).toBeDefined();
      view.unmount();
    }

    const root = renderTrade("/trade/BTC", true);
    expect(mobileNav(root).hasAttribute("hidden")).toBe(false);
  });

  test("book rows, account sections and quick-order controls keep the tap contract", () => {
    const view = renderTrade();

    const rows = [...view.container.querySelectorAll<HTMLElement>("[data-orderbook-row]")];
    expect(rows).toHaveLength(12);
    expect(rows.filter((row) => !hasTapTarget(row)).map(describeControl)).toEqual([]);

    const accountControls = [
      ...view.container.querySelectorAll<HTMLElement>("[data-account-sections] button"),
    ];
    expect(accountControls.length).toBeGreaterThan(0);
    expect(
      accountControls.filter((control) => !hasTapTarget(control)).map(describeControl),
    ).toEqual([]);

    const quick = view.getByTestId("mobile-quick-order");
    const controls = [...quick.querySelectorAll<HTMLElement>("button, input, select")];
    expect(controls.length).toBeGreaterThan(0);
    expect(controls.filter((control) => !hasTapTarget(control)).map(describeControl)).toEqual([]);

    const header = view.container.querySelector("[data-mobile-top-bar]");
    expect(header).not.toBeNull();
    expect(
      [...header!.querySelectorAll<HTMLElement>("button, a[href]")]
        .filter((control) => !hasTapTarget(control))
        .map(describeControl),
    ).toEqual([]);
  });

  test("one chart instance survives the root to pushed chart state", async () => {
    const view = renderTrade("/trade/BTC", true);
    expect(chartMounts).toBe(1);
    expect(view.container.querySelectorAll("[data-mobile-chart]")).toHaveLength(1);

    fireEvent.click(view.getByRole("button", { name: "Chart detail" }));
    await waitFor(() => {
      expect(view.getByTestId("mobile-trade-screen").dataset.mode).toBe("focus");
    });
    expect(view.getByTestId("location").textContent).toBe("/trade/BTC?view=chart");
    expect(chartMounts).toBe(1);
    expect(view.container.querySelectorAll("[data-mobile-chart]")).toHaveLength(1);

    fireEvent.click(view.getByRole("button", { name: /^back$/i }));
    await waitFor(() => {
      expect(view.getByTestId("mobile-trade-screen").dataset.mode).toBe("unified");
    });
    expect(view.getByTestId("location").textContent).toBe("/trade/BTC");
    expect(chartMounts).toBe(1);
  });

  test("the root header, book and quick order stay inside the flat units", () => {
    const view = renderTrade();
    expect(view.container.querySelector("table")).toBeNull();
    expect(view.container.querySelectorAll("[data-trade-split]")).toHaveLength(1);
    expect(view.container.querySelectorAll("[data-testid='mobile-quick-order']")).toHaveLength(1);
    expect(within(view.getByTestId("mobile-quick-order")).queryByRole("tab")).toBeNull();
  });
});
