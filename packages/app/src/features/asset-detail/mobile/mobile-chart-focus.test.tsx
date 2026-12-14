/// <reference types="bun-types" />
import "../../../../test/setup";

import { MobileAssetDetail } from "@/features/asset-detail/mobile/mobile-asset-detail";

import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { within } from "@testing-library/react";
import { useEffect, useState, type ReactElement } from "react";
import { MemoryRouter } from "react-router";
import type { AggregatedMarket } from "@0xsignal/shared";

import { CONNECT_WALLET_KEYS } from "@/components/connect-wallet-loader";
import { MobileShell } from "@/layouts/mobile/mobile-shell";
import type { MarketPrice } from "@/services/api";
import { useAuthStore } from "@/stores/use-auth-store";

import { market } from "@/test/fixtures";
import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../../test/render";

type View = ReturnType<typeof renderDom>;
type FormFactor = "compact" | "medium" | "expanded";

const noop = (): void => undefined;
const TRADE_ORDER_FORM_KEY = CONNECT_WALLET_KEYS.tradeOrderForm;
const OWN = "0x0000000000000000000000000000000000000001";

function price(symbol: string): MarketPrice {
  const quote = {
    price: 100,
    change24h: 0,
    volume24h: 1_000_000,
    openInterest: 500,
    funding: 0.0001,
    markPx: 100,
    midPx: 100,
    prevDayPx: 98,
  };
  return { symbol, ...quote, timestamp: new Date(0), quote };
}

const btcPrice = price("BTC");
const btcMarket: AggregatedMarket = market();
const marketList: readonly AggregatedMarket[] = [btcMarket];
const btcCtx = {
  markPx: 100,
  prevDayPx: 98,
  funding: 0.0001,
  dayNtlVlm: 1_000_000,
  openInterest: 500,
  oraclePx: 99.5,
};
const btcAsset = { symbol: "BTC", isSpot: false, price: btcPrice };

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

const modules = {
  chart: await import("@/features/asset-detail/mobile/mobile-chart-panel"),
  orderbook: await import("@/features/trade/mobile/mobile-orderbook"),
  bookDetail: await import("@/features/trade/mobile/mobile-orderbook-detail"),
  accountDetail: await import("@/features/trade/mobile/mobile-account-detail"),
  accountData: await import("@/features/trade/hooks/use-position-management-data"),
  balances: await import("@/features/trade/hooks/use-user-balances"),
  portfolio: await import("@/features/portfolio/hooks/use-portfolio-data"),
  funding: await import("@/features/asset-detail/hooks/use-funding-countdown"),
  mids: await import("@/features/trade/hooks/use-all-mids"),
  liveCtx: await import("@/features/trade/hooks/use-live-asset-ctx"),
  tradeList: await import("@/features/trade/hooks/use-trade-list"),
  annotation: await import("@/features/trade/hooks/use-trade-annotation"),
  logo: await import("@/features/trade/hooks/use-hyperliquid-symbol-logo"),
  assetPrice: await import("@/features/asset-detail/hooks/use-asset-price"),
  formFactor: await import("@/lib/form-factor"),
  formFactorHook: await import("@/lib/form-factor/use-form-factor"),
  meta: await import("@/features/trade/hooks/use-hyperliquid-meta"),
  walletLoader: await import("@/components/connect-wallet-loader"),
  userData: await import("@/features/trade/hooks/use-user-data"),
  placeOrder: await import("@/features/trade/hooks/use-place-order"),
  adjustLeverage: await import("@/features/trade/hooks/use-adjust-leverage-mutation"),
  marginMode: await import("@/features/trade/hooks/use-margin-mode-mutation"),
  effectiveAddress: await import("@/hooks/use-effective-address"),
};

let chartMounts = 0;
let orderbookMounts = 0;
let walletMounts: string[] = [];
let formFactor: FormFactor = "compact";

function CountingWalletMount({ mountKey }: { mountKey: string }) {
  useEffect(() => {
    walletMounts.push(mountKey);
  }, [mountKey]);
  return null;
}

function ChartPanelStub({
  symbol,
  interval,
  onIntervalChange,
  mode,
}: {
  symbol: string;
  interval?: string;
  mode?: "root" | "detail";
  onIntervalChange?: (interval: string) => void;
}) {
  const [indicators, setIndicators] = useState(0);
  useEffect(() => {
    chartMounts += 1;
  }, []);
  const chartMode = mode ?? "root";
  return (
    <div
      data-testid="mobile-chart-panel"
      data-symbol={symbol}
      data-interval={interval}
      data-chart-mode={chartMode}
    >
      <span data-testid="chart-indicators">{indicators}</span>
      <button
        type="button"
        onClick={() => {
          setIndicators((value) => value + 1);
        }}
      >
        Add indicator
      </button>
      <button
        type="button"
        onClick={() => {
          onIntervalChange?.("1h");
        }}
      >
        Set 1h
      </button>
    </div>
  );
}

function OrderbookStub({ symbol, layout }: { symbol: string; layout?: "full" | "compact" }) {
  useEffect(() => {
    orderbookMounts += 1;
  }, []);
  return <div data-testid="mobile-orderbook" data-symbol={symbol} data-layout={layout ?? "full"} />;
}

function BookDetailStub({
  symbol,
  layout,
  onBack,
}: {
  symbol: string;
  layout?: "default" | "symmetric";
  onBack?: (() => void) | undefined;
}) {
  return (
    <div
      data-testid="mobile-orderbook-detail"
      data-symbol={symbol}
      data-layout={layout ?? "default"}
    >
      {onBack !== undefined && (
        <button type="button" aria-label="Back" onClick={onBack}>
          Back
        </button>
      )}
    </div>
  );
}

const emptyOrders = () => ({
  data: [],
  isLoading: false,
  isError: false,
  refetch: noop,
});

const accountView = () => ({
  marginSummary: CH_DATA.marginSummary,
  totalUnrealizedPnl: 0,
});

function AccountDetailStub({ entry, onBack }: { entry: string; onBack: () => void }) {
  return (
    <div data-testid="mobile-account-detail" data-entry={entry}>
      <button type="button" aria-label="Back" onClick={onBack}>
        Back
      </button>
    </div>
  );
}

let scopes: ModuleStubScope[] = [];

const installStubs = (): void => {
  scopes = [
    stubModule(modules.chart, () => ({ MobileChartPanel: ChartPanelStub })),
    stubModule(modules.orderbook, () => ({ MobileOrderbook: OrderbookStub })),
    stubModule(modules.bookDetail, () => ({ MobileOrderbookDetail: BookDetailStub })),
    stubModule(modules.accountDetail, () => ({ MobileAccountDetail: AccountDetailStub })),
    stubModule(modules.accountData, () => ({
      usePositionManagementData: () => ({
        readOnly: false,
        signingDisabled: false,
        positions: [],
        isChLoading: false,
        isChError: false,
        retryPositions: noop,
        openOrdersCount: 0,
        isOoLoading: false,
        tabCounts: { balances: 0, positions: 0, openOrders: 0 },
      }),
    })),
    stubModule(modules.balances, () => ({
      useUserBalances: accountView,
      useWhaleBalances: accountView,
    })),
    stubModule(modules.portfolio, () => ({ useWhaleOpenOrders: emptyOrders })),
    stubModule(modules.funding, () => ({
      useNextFundingTime: () => null,
      useFundingCountdown: () => "01:00:00",
    })),
    stubModule(modules.mids, () => ({ useLiveMidPrice: () => undefined })),
    stubModule(modules.liveCtx, () => ({ useLiveAssetCtx: () => btcCtx })),
    stubModule(modules.tradeList, () => ({
      useTradeList: () => ({
        data: { assets: marketList },
        state: { status: "ready" },
        isLoading: false,
        isPending: false,
        isError: false,
        error: null,
        dataUpdatedAt: 0,
        refetch: noop,
      }),
    })),
    stubModule(modules.annotation, () => ({
      useTradeAnnotation: () => ({ data: { displayName: "Bitcoin", description: "" } }),
    })),
    stubModule(modules.logo, () => ({ useHyperliquidSymbolLogo: () => ({ data: undefined }) })),
    stubModule(modules.assetPrice, () => ({
      useAssetPrice: () => ({
        data: btcPrice,
        error: null,
        refetch: noop,
        state: { status: "ready" },
      }),
    })),
    stubModule(modules.formFactor, () => ({ useFormFactor: () => formFactor })),
    stubModule(modules.formFactorHook, () => ({ useFormFactor: () => formFactor })),
    stubModule(modules.meta, () => ({
      useHyperliquidMeta: () => ({
        meta: [],
        state: { status: "ready", data: [], stale: false },
        refetch: noop,
        isLoading: false,
        error: null,
        getPrecision: () => ({ szDecimals: 2, maxLeverage: 50 }),
        getAssetIndex: () => 0,
        precisionMap: new Map(),
      }),
    })),
    stubModule(modules.walletLoader, () => ({ ConnectWalletMount: CountingWalletMount })),
    stubModule(modules.userData, () => ({
      useClearinghouseState: () => ({ data: CH_DATA }),
      useSpotClearinghouseState: () => ({ data: SPOT_DATA }),
      useOpenOrders: emptyOrders,
    })),
    stubModule(modules.placeOrder, () => ({
      usePlaceOrder: () => ({ mutate: mock(() => {}), isPending: false }),
    })),
    stubModule(modules.adjustLeverage, () => ({
      useAdjustLeverageMutation: () => ({ isPending: false, confirm: noop }),
    })),
    stubModule(modules.marginMode, () => ({
      useMarginModeMutation: () => ({ isPending: false, confirm: noop }),
    })),
    stubModule(modules.effectiveAddress, () => ({
      useOwnAddress: () => OWN,
      useWhaleAddress: () => undefined,
      useIsSigningDisabled: () => false,
    })),
  ];
};

installStubs();

function screenTree(): ReactElement {
  return (
    <MemoryRouter initialEntries={["/trade/BTC"]}>
      <MobileShell>
        <MobileAssetDetail asset={btcAsset} symbol="BTC" />
      </MobileShell>
    </MemoryRouter>
  );
}

const screenMode = (view: View): string | null =>
  view.getByTestId("mobile-trade-screen").dataset.mode ?? null;
const chartMode = (view: View): string | null =>
  view.getByTestId("mobile-chart-panel").dataset.chartMode ?? null;

const chartButton = (view: View): HTMLElement => view.getByRole("button", { name: "Chart detail" });

const backButton = (view: View): HTMLElement => view.getByRole("button", { name: /^back$/i });

const bottomNav = (view: View): HTMLElement => {
  const nav = view.container.querySelector<HTMLElement>("[data-mobile-nav]");
  if (nav === null) throw new Error("missing mobile bottom nav");
  return nav;
};

const navHidden = (view: View): boolean => bottomNav(view).hasAttribute("hidden");

const openChart = (view: View): void => {
  fireEvent.click(chartButton(view));
};

beforeEach(() => {
  chartMounts = 0;
  orderbookMounts = 0;
  walletMounts = [];
  formFactor = "compact";
  useAuthStore.setState({ token: "test-token", isAuthenticated: true });
});

afterEach(() => {
  cleanup();
  document.querySelector("#overlay-root")?.replaceChildren();
  useAuthStore.setState({ token: null, isAuthenticated: false });
});

afterAll(() => {
  for (const scope of scopes.splice(0)) scope.restore();
});

describe("pushed chart detail inside the mobile shell", () => {
  test("pushes the detail state, hides the nav and returns without remounting the chart", () => {
    const view = renderDom(screenTree());

    expect(screenMode(view)).toBe("unified");
    expect(chartMode(view)).toBe("root");
    expect(view.getByTestId("mobile-orderbook").dataset.layout).toBe("compact");
    expect(view.queryByTestId("mobile-quick-order") === null).toBe(false);
    expect(view.container.querySelectorAll("[data-account-sections]")).toHaveLength(1);
    const rootCards = Array.from(
      view.container.querySelectorAll<HTMLElement>('[data-role="card"]'),
    );
    expect(rootCards.map((card) => card.dataset.surface)).toEqual([
      "chart",
      "trade-book",
      "trade-form",
    ]);
    expect(rootCards[1]!.contains(view.getByTestId("mobile-orderbook"))).toBe(true);
    expect(view.container.querySelector('[data-surface="chart-trade"]')).toBeNull();
    expect(view.getByRole("heading", { name: /^Open Orders/ })).not.toBeNull();
    expect(view.getByRole("heading", { name: /^Assets/ })).not.toBeNull();
    expect(view.getByRole("heading", { name: /^Info/ })).not.toBeNull();
    expect(view.getByRole("button", { name: "History" })).not.toBeNull();
    expect(navHidden(view)).toBe(false);

    openChart(view);

    expect(screenMode(view)).toBe("focus");
    expect(chartMode(view)).toBe("detail");
    expect(view.getByTestId("mobile-orderbook-detail")).not.toBeNull();
    expect(view.getByTestId("mobile-orderbook-detail").dataset.layout).toBe("symmetric");
    expect(view.queryByTestId("mobile-quick-order") === null).toBe(true);

    expect(view.queryByTestId("chart-focus-quick-bar") === null).toBe(true);
    expect(view.container.querySelector("[data-chart-quick-bar]")).toBeNull();
    expect(
      view.getByTestId("mobile-trade-screen").querySelector('[aria-label="Quick order"]'),
    ).toBeNull();
    expect(navHidden(view)).toBe(true);

    const hero = view.container.querySelector<HTMLElement>("[data-chart-hero]");
    expect(hero).not.toBeNull();

    const priceBlock = view.container.querySelector<HTMLElement>("[data-chart-price-block]");
    expect(priceBlock).not.toBeNull();
    const [priceColumn, stats] = Array.from(priceBlock!.children);
    expect(priceColumn).toBeDefined();
    expect(stats?.tagName).toBe("DL");
    expect(stats?.children).toHaveLength(4);

    const chartSurfaces = Array.from(
      view.container.querySelectorAll<HTMLElement>('[data-surface="chart-trade"]'),
    );
    expect(chartSurfaces).toHaveLength(1);
    const chartSurface = chartSurfaces[0]!;
    expect(chartSurface.dataset.role).toBe("card");
    expect(chartSurface.children).toHaveLength(1);
    expect(chartSurface.firstElementChild).toBe(view.getByTestId("mobile-orderbook-detail"));
    expect(chartSurface.querySelector("[data-chart-quick-bar]")).toBeNull();
    expect(chartSurface.contains(view.getByTestId("mobile-chart-panel"))).toBe(false);
    expect(view.container.querySelector('[data-surface="trade"]')).toBeNull();
    expect(view.container.querySelector('[data-surface="trade-book"]')).toBeNull();
    expect(view.container.querySelector('[data-surface="trade-form"]')).toBeNull();

    expect(chartMounts).toBe(1);
    expect(orderbookMounts).toBe(1);
    expect(walletMounts.filter((key) => key === TRADE_ORDER_FORM_KEY)).toHaveLength(1);

    fireEvent.click(backButton(view));

    expect(screenMode(view)).toBe("unified");
    expect(chartMode(view)).toBe("root");
    expect(
      Array.from(
        view.container.querySelectorAll<HTMLElement>('[data-role="card"]'),
        (card) => card.dataset.surface,
      ),
    ).toEqual(["chart", "trade-book", "trade-form"]);
    expect(view.container.querySelector('[data-surface="chart-trade"]')).toBeNull();
    expect(navHidden(view)).toBe(false);
    expect(chartMounts).toBe(1);
  });

  test("the chart view offers no buy or sell bar and keeps the order form mounted", () => {
    const view = renderDom(screenTree());
    openChart(view);

    expect(navHidden(view)).toBe(true);
    expect(view.queryByTestId("chart-focus-quick-bar") === null).toBe(true);
    expect(view.container.querySelector("[data-chart-quick-bar]")).toBeNull();
    expect(
      view.getByTestId("mobile-trade-screen").querySelector('[aria-label="Quick order"]'),
    ).toBeNull();
    expect(view.queryByRole("dialog") === null).toBe(true);
    expect(walletMounts.filter((key) => key === TRADE_ORDER_FORM_KEY)).toHaveLength(1);

    fireEvent.click(backButton(view));

    expect(screenMode(view)).toBe("unified");
    expect(
      within(view.getByTestId("mobile-quick-order")).getByRole("button", { name: /^Buy$/ }),
    ).not.toBeNull();
    expect(walletMounts.filter((key) => key === TRADE_ORDER_FORM_KEY)).toHaveLength(1);
  });

  test("keeps interval, indicators and order-form state across push and back", () => {
    const view = renderDom(screenTree());

    fireEvent.click(view.getByRole("button", { name: "Add indicator" }));
    fireEvent.click(view.getByRole("button", { name: "Add indicator" }));
    fireEvent.click(view.getByRole("button", { name: "Set 1h" }));

    const quick = within(view.getByTestId("mobile-quick-order"));
    fireEvent.click(quick.getByRole("button", { name: /^Sell$/ }));
    fireEvent.change(quick.getByLabelText(/^Size \(/), { target: { value: "2" } });

    openChart(view);

    expect(view.getByTestId("mobile-chart-panel").dataset.interval).toBe("1h");
    expect(view.getByTestId("chart-indicators").textContent).toBe("2");
    expect(navHidden(view)).toBe(true);

    fireEvent.click(backButton(view));

    expect(view.getByTestId("mobile-chart-panel").dataset.interval).toBe("1h");
    expect(view.getByTestId("chart-indicators").textContent).toBe("2");
    const restored = within(view.getByTestId("mobile-quick-order"));
    expect(restored.getByRole("button", { name: /^Sell$/ }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect((restored.getByLabelText(/^Size \(/) as HTMLInputElement).value).toBe("2");
    expect(navHidden(view)).toBe(false);
    expect(chartMounts).toBe(1);
  });

  test("back pops the chart view with no bar or sheet intercepting", () => {
    const view = renderDom(screenTree());
    openChart(view);

    expect(view.queryByTestId("chart-focus-quick-bar") === null).toBe(true);
    expect(view.queryByRole("dialog") === null).toBe(true);

    fireEvent.click(backButton(view));

    expect(screenMode(view)).toBe("unified");
    expect(view.queryByRole("dialog") === null).toBe(true);
    expect(navHidden(view)).toBe(false);
    expect(chartMounts).toBe(1);
  });

  test("an edge swipe from the left returns to the root screen", () => {
    const view = renderDom(screenTree());
    openChart(view);
    expect(screenMode(view)).toBe("focus");

    const surface = view
      .getByTestId("mobile-trade-screen")
      .querySelector<HTMLElement>("[data-mobile-scroll]")!;
    fireEvent.pointerDown(surface, { pointerId: 1, button: 0, clientX: 10, clientY: 220 });
    fireEvent.pointerMove(surface, { pointerId: 1, clientX: 90, clientY: 226 });
    fireEvent.pointerUp(surface, { pointerId: 1, clientX: 90, clientY: 226 });

    expect(screenMode(view)).toBe("unified");
    expect(navHidden(view)).toBe(false);
    expect(chartMounts).toBe(1);
  });

  test("a vertical edge drag cancels instead of navigating back", () => {
    const view = renderDom(screenTree());
    openChart(view);

    const surface = view
      .getByTestId("mobile-trade-screen")
      .querySelector<HTMLElement>("[data-mobile-scroll]")!;
    fireEvent.pointerDown(surface, { pointerId: 2, button: 0, clientX: 10, clientY: 220 });
    fireEvent.pointerMove(surface, { pointerId: 2, clientX: 30, clientY: 300 });
    fireEvent.pointerUp(surface, { pointerId: 2, clientX: 80, clientY: 300 });

    expect(screenMode(view)).toBe("focus");
    expect(navHidden(view)).toBe(true);
  });

  test("keeps two glass header actions on a fully transparent bar", () => {
    const view = renderDom(screenTree());
    const header = view.container.querySelector<HTMLElement>("header[data-mobile-top-bar]")!;
    const nav = view.container.querySelector<HTMLElement>("[data-mobile-nav]")!;

    expect(header.className).toContain("z-(--z-bar)");
    expect(header.className).not.toContain("bg-(--surface-fill)");
    expect(header.className).not.toContain("backdrop-blur");
    expect("glass" in header.dataset).toBe(false);
    expect(header.querySelectorAll("[data-mobile-icon-surface='glass']").length).toBe(2);
    expect(header.querySelectorAll("[data-mobile-icon-button='secondary']").length).toBe(2);
    expect(header.querySelectorAll("[data-mobile-icon-button='primary']").length).toBe(0);
    expect(header.querySelectorAll("[data-mobile-icon-button] svg").length).toBe(2);
    expect(header.textContent).toContain("BTC");

    // The frame is transparent, so the selector, the readout and both actions are pills of their
    // own on one glass recipe instead of a bar-level surface.
    expect(header.querySelectorAll("[data-mobile-header-bar]").length).toBe(0);
    const pills = Array.from(header.querySelectorAll<HTMLElement>('[data-role="pill"]'));
    expect(pills).toHaveLength(4);
    expect(pills.every((pill) => pill.dataset.material === "thin")).toBe(true);
    expect(pills.every((pill) => pill.dataset.elevation === "1")).toBe(true);
    expect(header.querySelectorAll('[data-market-selector="glass"]').length).toBe(1);

    const change = header.querySelector<HTMLElement>("[data-mobile-change]");
    expect(change).not.toBeNull();
    expect(change!.dataset.role).toBe("pill");
    expect(change!.dataset.material).toBe("thin");
    expect(change!.dataset.shape).toBe("capsule");
    expect(change!.textContent).toMatch(/^[+-]\d/);
    expect(change!.className).toContain("text-gain");

    const edge = header.querySelector<HTMLElement>("[data-top-bar-edge]");
    expect(edge).not.toBeNull();
    expect(edge!.getAttribute("aria-hidden")).toBe("true");
    expect(edge!.className).toMatch(/\[[^\]]*gradient\(/);

    const indicators = within(header).getByRole("button", { name: "Indicators" });
    expect(indicators.dataset.mobileIconButton).toBe("secondary");
    expect(indicators.parentElement?.parentElement).toBe(header);
    expect(nav.querySelectorAll("[data-material]").length).toBeGreaterThanOrEqual(1);
  });

  test("the chart detail header is a flat bar with glass actions", () => {
    const view = renderDom(screenTree());
    openChart(view);

    const header = view.container.querySelector<HTMLElement>("header[data-mobile-top-bar]")!;
    expect("glass" in header.dataset).toBe(false);
    expect(header.querySelectorAll("[data-mobile-icon-surface='glass']").length).toBe(3);
    expect(header.querySelectorAll("[data-mobile-icon-button='secondary']").length).toBe(2);

    const selectors = header.querySelectorAll<HTMLElement>('[data-market-selector="glass"]');
    expect(selectors).toHaveLength(1);
    const marketSelector = selectors[0]!;
    expect(marketSelector.dataset.role).toBe("pill");
    expect(marketSelector.textContent).toContain("BTC-USDC");
    expect(Object.hasOwn(marketSelector.dataset, "mobileIconSurface")).toBe(false);

    expect(within(header).queryByRole("button", { name: "More" })).toBeNull();
    expect(within(header).queryByRole("button", { name: "Menu" })).toBeNull();
    expect(header.querySelector('[aria-haspopup="menu"]')).toBeNull();

    const back = within(header).getByRole("button", { name: /^back$/i });
    expect(back.dataset.mobileIconButton).toBe("primary");

    const star = within(header).getByRole("button", { name: "Add to watchlist" });
    expect(star.dataset.mobileIconButton).toBe("secondary");
    expect(star.parentElement?.children).toHaveLength(2);

    const alerts = within(header).getByRole("link", { name: "Alerts" });
    expect(star.parentElement?.contains(alerts)).toBe(true);
    expect(alerts.dataset.mobileIconSurface).toBe("glass");

    for (const glyph of header.querySelectorAll("[data-mobile-icon-surface='glass'] svg")) {
      expect(glyph.getAttribute("stroke-width")).toBe("1.75");
    }

    expect(star.getAttribute("aria-pressed")).toBe("false");
    expect(star.className).toContain("focus-ring");
    expect(star.className).toContain("[--press-scale:0.96]");

    fireEvent.click(star);

    const watched = within(header).getByRole("button", { name: "Remove from watchlist" });
    expect(watched.getAttribute("aria-pressed")).toBe("true");
    expect(watched.className).toContain("text-brand");
    expect(watched.className).toContain("bg-(--state-selected-fill)");
  });

  test("pushed account keeps the root mounted, hides the nav and backs out", () => {
    const view = renderDom(screenTree());

    fireEvent.click(view.getByRole("button", { name: "History" }));

    expect(screenMode(view)).toBe("account");
    expect(view.getByTestId("mobile-account-detail").dataset.entry).toBe("history");
    expect(navHidden(view)).toBe(true);
    expect(view.getByTestId("mobile-chart-panel")).not.toBeNull();
    expect(chartMounts).toBe(1);

    fireEvent.click(
      view.getByTestId("mobile-account-detail").querySelector('[aria-label="Back"]')!,
    );

    expect(screenMode(view)).toBe("unified");
    expect(navHidden(view)).toBe(false);
    expect(view.container.querySelector("[data-account-sections]")).not.toBeNull();
    expect(chartMounts).toBe(1);
  });
});
