/// <reference types="bun-types" />
import "../../../../test/setup";

import { MobileAssetDetail } from "@/features/asset-detail/mobile/mobile-asset-detail";
import { MobileMarketHeader } from "@/features/asset-detail/mobile/mobile-market-header";
import { MobileMarketPickerPage } from "@/features/asset-detail/mobile/mobile-market-picker-page";

import { afterAll, afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { waitFor, within } from "@testing-library/react";
import { useEffect, useState, type ComponentProps, type ReactElement } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import type { AggregatedMarket } from "@0xsignal/shared";

import { CONNECT_WALLET_KEYS } from "@/components/connect-wallet-loader";
import {
  MobileChromeProvider,
  MobileNavSlot,
  useMobileChrome,
} from "@/layouts/mobile/mobile-shell";
import type { MarketPrice } from "@/services/api";
import { useAuthStore } from "@/stores/use-auth-store";
import { useMarketDataStore } from "@/stores/use-market-data-store";

import { market } from "@/test/fixtures";
import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../../test/render";

type View = ReturnType<typeof renderDom>;
type FormFactor = "compact" | "medium" | "expanded";
interface AssetView {
  readonly symbol: string;
  readonly isSpot: boolean;
  readonly price: MarketPrice;
}

const noop = (): void => undefined;
const TRADE_ORDER_FORM_KEY = CONNECT_WALLET_KEYS.tradeOrderForm;
const OWN = "0x0000000000000000000000000000000000000001";

function price(
  symbol: string,
  values: {
    price: number;
    prevDayPx: number;
    volume: number;
    openInterest: number;
    funding: number;
  },
): MarketPrice {
  const quote = {
    price: values.price,
    change24h: 0,
    volume24h: values.volume,
    openInterest: values.openInterest,
    funding: values.funding,
    markPx: values.price,
    midPx: values.price,
    prevDayPx: values.prevDayPx,
  };
  return { symbol, ...quote, timestamp: new Date(0), quote };
}

const btcPrice = price("BTC", {
  price: 100,
  prevDayPx: 98,
  volume: 1_000_000,
  openInterest: 500,
  funding: 0.0001,
});
const purrPrice = price("PURR/USDC", {
  price: 2,
  prevDayPx: 1.9,
  volume: 500_000,
  openInterest: 0,
  funding: 0,
});

const btcMarket = market({ openInterest: "500" });
const ethMarket = market({
  coin: "ETH",
  rawCoin: "ETH",
  displaySymbol: "ETH-USDC",
  markPx: "200",
  prevDayPx: "100",
  dayNtlVlm: "900000",
});
const solMarket = market({
  coin: "SOL",
  rawCoin: "SOL",
  displaySymbol: "SOL-USDC",
  markPx: "50",
  prevDayPx: "100",
  dayNtlVlm: "800000",
});
const purrMarket = market({
  coin: "PURR",
  rawCoin: "PURR/USDC",
  displaySymbol: "PURR-USDC",
  name: "PURR/USDC",
  marketType: "spot",
  category: "spot",
  markPx: "2",
  prevDayPx: "1.9",
  dayNtlVlm: "500000",
  circulatingSupply: "1000000",
  evmContract: "0xabc1230000000000000000000000000000000001",
  maxLeverage: 1,
});
const marketList: readonly AggregatedMarket[] = [btcMarket, ethMarket, solMarket, purrMarket];
const btcCtx = {
  markPx: 100,
  prevDayPx: 98,
  funding: 0.0001,
  dayNtlVlm: 1_000_000,
  openInterest: 500,
  oraclePx: 99.5,
};
const btcAsset: AssetView = { symbol: "BTC", isSpot: false, price: btcPrice };
const ethAsset: AssetView = { symbol: "ETH", isSpot: false, price: { ...btcPrice, symbol: "ETH" } };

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
const SPOT_DATA = {
  balances: [
    { coin: "USDC", total: "10000", hold: "0" },
    { coin: "HYPE", total: "5", hold: "0" },
  ],
};

const modules = {
  chart: await import("@/features/asset-detail/mobile/mobile-chart-panel"),
  orderbook: await import("@/features/trade/mobile/mobile-orderbook"),
  bookDetail: await import("@/features/trade/mobile/mobile-orderbook-detail"),
  positions: await import("@/features/trade/mobile/mobile-positions-panel"),
  accountDetail: await import("@/features/trade/mobile/mobile-account-detail"),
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
  assetContent: await import("@/features/asset-detail/components/asset-content"),
  tradeDropdown: await import("@/features/trade/components/trade-dropdown"),
};

let chartMounts = 0;
let orderbookMounts = 0;
let sectionsMounts = 0;
const ACCOUNT_SECTION_LABELS = ["Open Orders", "Assets", "Info"] as const;
let walletMounts: string[] = [];
let formFactor: FormFactor = "compact";
let selectMarket = mock((_selection: unknown) => undefined);
let backPicker = mock(() => undefined);
let openPicker = mock(() => undefined);
let openIndicators = mock(() => undefined);
let openChart = mock(() => undefined);
let retryPrice = mock(() => undefined);
const realInitializeStreamClient = useMarketDataStore.getState().initializeStreamClient;
let initCalls = 0;

function CountingWalletMount({ mountKey }: { mountKey: string }) {
  useEffect(() => {
    walletMounts.push(mountKey);
  }, [mountKey]);
  return null;
}

function PushChromeProbe() {
  const { setHidden } = useMobileChrome();
  useEffect(() => {
    setHidden(true);
    return () => {
      setHidden(false);
    };
  }, [setHidden]);
  return null;
}

function ChartPanelStub({
  symbol,
  interval,
  onIntervalChange,
  mode,
  onOpenDetail,
  indicatorSheetOpen,
}: {
  symbol: string;
  interval?: string;
  mode?: "root" | "detail";
  onIntervalChange?: (interval: string) => void;
  onOpenDetail?: (() => void) | undefined;
  indicatorSheetOpen?: boolean | undefined;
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
      data-indicator-sheet={String(indicatorSheetOpen === true)}
    >
      <span data-testid="chart-indicators">{indicators}</span>
      {chartMode === "root" && onOpenDetail !== undefined && (
        <button type="button" onClick={onOpenDetail}>
          Open chart detail
        </button>
      )}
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

function OrderbookStub({
  symbol,
  layout,
  onOpenDetail,
}: {
  symbol: string;
  layout?: "full" | "compact";
  onOpenDetail?: (() => void) | undefined;
}) {
  useEffect(() => {
    orderbookMounts += 1;
  }, []);
  return (
    <div data-testid="mobile-orderbook" data-symbol={symbol} data-layout={layout ?? "full"}>
      {onOpenDetail !== undefined && (
        <button type="button" onClick={onOpenDetail}>
          Open order book
        </button>
      )}
      <div data-book-side="ask">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={`ask-${index}`} data-book-row="" />
        ))}
      </div>
      <div data-book-side="bid">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={`bid-${index}`} data-book-row="" />
        ))}
      </div>
    </div>
  );
}

function BookDetailStub({ symbol, onBack }: { symbol: string; onBack?: (() => void) | undefined }) {
  return (
    <div data-testid="mobile-orderbook-detail" data-symbol={symbol}>
      {onBack !== undefined && (
        <button type="button" aria-label="Back" onClick={onBack}>
          Back
        </button>
      )}
    </div>
  );
}

function AccountSectionsStub({ onOpen }: { onOpen: (entry: string) => void }) {
  useEffect(() => {
    sectionsMounts += 1;
  }, []);
  return (
    <div data-account-sections="" className="flex w-full min-w-0 flex-col gap-2">
      {ACCOUNT_SECTION_LABELS.map((label) => (
        <h2 key={label}>{label}</h2>
      ))}
      <button
        type="button"
        onClick={() => {
          onOpen("history");
        }}
      >
        History
      </button>
    </div>
  );
}

function AccountDetailStub({ entry, onBack }: { entry: string; onBack: () => void }) {
  return (
    <div data-testid="mobile-account-detail" data-entry={entry}>
      <button type="button" aria-label="Back" onClick={onBack}>
        Back
      </button>
    </div>
  );
}

const TradingGridStub = ({ symbol }: { symbol: string }) => (
  <div id="trading-grid" data-testid="trading-grid">
    {symbol}
  </div>
);
const TradeDropdownStub = ({ currentSymbol }: { currentSymbol: string }) => (
  <span id="trade-dropdown" data-testid="trade-dropdown">
    {currentSymbol}
  </span>
);

// `asset-content` memoizes the real grid at module load, so stubbing the grid
// namespace cannot reach it once another test file evaluated the module first.
// Stubbing the desktop branch itself keeps the expanded probe order-independent.
function AssetContentStub({
  asset,
  symbol,
  priceError,
}: {
  asset: AssetView;
  symbol: string;
  priceError?: boolean;
}) {
  return (
    <div
      data-testid="desktop-asset-content"
      data-symbol={symbol}
      data-price={asset.price.price}
      data-price-error={String(priceError === true)}
    >
      <TradingGridStub symbol={symbol} />
      <TradeDropdownStub currentSymbol={symbol} />
    </div>
  );
}

// A `memo` export cannot be redefined on the namespace, but `spyOn` can still
// replace it with a component wrapper that renders the desktop probe.
function stubAssetContent(): ModuleStubScope {
  type StubProps = ComponentProps<typeof AssetContentStub>;
  const namespace = modules.assetContent as unknown as {
    AssetContent: (props: StubProps) => ReactElement;
  };
  const spy = spyOn(namespace, "AssetContent") as unknown as {
    mockImplementation(fn: (props: StubProps) => ReactElement): void;
    mockRestore(): void;
  };
  spy.mockImplementation((props) => <AssetContentStub {...props} />);
  return {
    restore: () => {
      spy.mockRestore();
    },
  };
}

let scopes: ModuleStubScope[] = [];

const installStubs = (): void => {
  scopes = [
    stubModule(modules.chart, () => ({ MobileChartPanel: ChartPanelStub })),
    stubModule(modules.orderbook, () => ({ MobileOrderbook: OrderbookStub })),
    stubModule(modules.bookDetail, () => ({ MobileOrderbookDetail: BookDetailStub })),
    stubModule(modules.positions, () => ({ MobileAccountSections: AccountSectionsStub })),
    stubModule(modules.accountDetail, () => ({ MobileAccountDetail: AccountDetailStub })),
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
        refetch: retryPrice,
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
    })),
    stubModule(modules.placeOrder, () => ({
      usePlaceOrder: () => ({ mutate: () => undefined, isPending: false }),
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
    stubAssetContent(),
    stubModule(modules.tradeDropdown, () => ({ TradeDropdown: TradeDropdownStub })),
  ];
};

installStubs();
const { AssetDetail } = await import("@/pages/asset-detail");

function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname}
      {location.search}
    </output>
  );
}

function shellTree(
  overrides: { asset?: AssetView; symbol?: string; priceError?: boolean; view?: string } = {},
): ReactElement {
  const asset = overrides.asset ?? btcAsset;
  const symbol = overrides.symbol ?? asset.symbol;
  const entry =
    overrides.view === undefined ? `/trade/${symbol}` : `/trade/${symbol}?view=${overrides.view}`;
  return (
    <MemoryRouter initialEntries={[entry]}>
      <MobileAssetDetail
        asset={asset}
        symbol={symbol}
        priceError={overrides.priceError}
        onRetryPrice={retryPrice}
      />
      <LocationProbe />
    </MemoryRouter>
  );
}

const renderShell = (overrides: Parameters<typeof shellTree>[0] = {}): View =>
  renderDom(shellTree(overrides));

function renderHeader(overrides: Partial<ComponentProps<typeof MobileMarketHeader>> = {}): View {
  return renderDom(
    <MemoryRouter>
      <MobileMarketHeader
        symbol="BTC"
        displayName="Bitcoin"
        isSpot={false}
        price={btcPrice}
        tradeAsset={btcMarket}
        onOpenMarketPicker={openPicker}
        onOpenIndicators={openIndicators}
        onOpenChartDetail={openChart}
        onRetryPrice={retryPrice}
        {...overrides}
      />
    </MemoryRouter>,
  );
}

function routeTree(): ReactElement {
  return (
    <MemoryRouter initialEntries={["/trade/BTC"]}>
      <Routes>
        <Route path="/trade/:symbol" element={<AssetDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

const locationText = (view: View): string => view.getByTestId("location").textContent ?? "";
const rowCoins = (view: View): (string | null)[] =>
  Array.from(
    view.baseElement.querySelectorAll<HTMLElement>("[data-market-row]"),
    (row) => row.dataset.marketRow ?? null,
  );
const selectedCoin = (selection: unknown): string | null => {
  if (typeof selection === "string") return selection;
  if (typeof selection !== "object" || selection === null || !("rawCoin" in selection)) return null;
  const rawCoin = (selection as { rawCoin: unknown }).rawCoin;
  return typeof rawCoin === "string" ? rawCoin : null;
};
const screenMode = (view: View): string | null =>
  view.getByTestId("mobile-trade-screen").dataset.mode ?? null;
const chartMode = (view: View): string | null =>
  view.getByTestId("mobile-chart-panel").dataset.chartMode ?? null;
const backButton = (view: View): HTMLElement => view.getByRole("button", { name: /^back$/i });

// React 19 falls back to its selection polyfill when the environment has no
// `oninput`, so it reads the value only after focusin + keyup. The prototype
// setter is required because React's value tracker owns the instance property.
async function setSearchValue(input: HTMLInputElement, value: string): Promise<void> {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input) as object, "value")?.set?.call(
    input,
    value,
  );
  fireEvent.focusIn(input);
  fireEvent.keyUp(input);
  fireEvent.change(input);
  await Promise.resolve();
}

beforeEach(() => {
  chartMounts = 0;
  orderbookMounts = 0;
  sectionsMounts = 0;
  walletMounts = [];
  formFactor = "compact";
  initCalls = 0;
  selectMarket = mock((_selection: unknown) => undefined);
  backPicker = mock(() => undefined);
  openPicker = mock(() => undefined);
  openIndicators = mock(() => undefined);
  openChart = mock(() => undefined);
  retryPrice = mock(() => undefined);
  useAuthStore.setState({ token: "test-token", isAuthenticated: true });
  useMarketDataStore.setState({
    initializeStreamClient: () => {
      initCalls += 1;
      return {} as ReturnType<typeof realInitializeStreamClient>;
    },
  });
});

afterEach(() => {
  cleanup();
  document.querySelector("#overlay-root")?.replaceChildren();
  useAuthStore.setState({ token: null, isAuthenticated: false });
  useMarketDataStore.setState({ initializeStreamClient: realInitializeStreamClient });
});

afterAll(() => {
  for (const scope of scopes.splice(0)) scope.restore();
  useMarketDataStore.setState({ initializeStreamClient: realInitializeStreamClient });
});

describe("flat mobile trade root", () => {
  test("renders one flat screen with no section tabs, content glass or stats block", () => {
    const view = renderShell();

    expect(view.container.querySelectorAll('[role="tablist"]').length).toBe(0);
    for (const label of ["Chart", "Book", "Trade", "Positions"]) {
      expect(view.queryByRole("tab", { name: label }) === null).toBe(true);
    }

    expect(screenMode(view)).toBe("unified");
    expect(chartMode(view)).toBe("root");
    expect(view.getByTestId("mobile-chart-panel")).not.toBeNull();
    expect(view.getByTestId("mobile-orderbook").dataset.layout).toBe("compact");
    expect(view.getByTestId("mobile-quick-order")).not.toBeNull();
    expect(view.container.querySelector("[data-account-sections]")).not.toBeNull();
    for (const label of ACCOUNT_SECTION_LABELS) {
      expect(view.getByRole("heading", { name: label })).not.toBeNull();
    }

    const text = view.container.textContent ?? "";
    expect(text).toContain("Bitcoin");
    expect(text).toContain("+2.04%");
    expect(text).not.toContain("Stats");
    expect(text).not.toContain("24h Change");

    const chartContentMaterial = Array.from(
      view.container.querySelectorAll("[data-material]"),
    ).filter(
      (node) =>
        node.closest('[data-testid="mobile-quick-order"]') === null &&
        node.closest("[data-mobile-top-bar]") === null,
    );
    expect(chartContentMaterial.length).toBe(0);
    expect(view.container.querySelectorAll("[data-mobile-icon-surface='glass']").length).toBe(2);
    expect(view.container.querySelectorAll("[data-glass]").length).toBe(0);

    expect(chartMounts).toBe(1);
    expect(orderbookMounts).toBe(1);
    expect(sectionsMounts).toBe(1);
    expect("MobileAccountSections" in modules.positions).toBe(true);
    expect("MobileAccountChips" in modules.positions).toBe(false);
    expect(walletMounts.filter((key) => key === TRADE_ORDER_FORM_KEY)).toHaveLength(1);
    expect(locationText(view)).toBe("/trade/BTC");
    expect(initCalls).toBe(0);
  });

  test("composes the book and quick order in one 46/54 split with six levels a side", () => {
    const view = renderShell();
    const split = view.getByTestId("mobile-orderbook").closest<HTMLElement>("[data-trade-split]");

    expect(split).not.toBeNull();
    expect(split!.contains(view.getByTestId("mobile-quick-order"))).toBe(true);
    expect(split!.contains(view.getByTestId("mobile-chart-panel"))).toBe(false);
    expect(split!.contains(view.container.querySelector("[data-account-sections]")!)).toBe(false);
    expect(split!.className).toContain("grid");
    expect(split!.className).toContain("grid-cols-[46fr_54fr]");
    expect(split!.className).toContain("gap-3");
    expect(split!.className).toContain("w-full");
    expect(split!.className).toContain("min-w-0");

    const book = view.getByTestId("mobile-orderbook");
    expect(book.querySelectorAll('[data-book-side="ask"] [data-book-row]').length).toBe(6);
    expect(book.querySelectorAll('[data-book-side="bid"] [data-book-row]').length).toBe(6);
  });

  test("keeps the root, chart, split and form inside the viewport width contract", () => {
    const view = renderShell();
    const screen = view.getByTestId("mobile-trade-screen");
    const scroller = screen.querySelector<HTMLElement>("[data-mobile-scroll]")!;
    const chartHost = screen.querySelector<HTMLElement>("[data-chart-host]")!;
    const split = screen.querySelector<HTMLElement>("[data-trade-split]")!;

    expect(screen.className).toContain("min-w-0");
    expect(scroller.className).toContain("w-full");
    expect(scroller.className).toContain("min-w-0");
    expect(chartHost.className).toContain("w-full");
    expect(chartHost.className).toContain("min-w-0");
    expect(split.className).toContain("w-full");
    expect(split.className).toContain("min-w-0");

    const book = view.getByTestId("mobile-orderbook");
    const quick = view.getByTestId("mobile-quick-order");
    const bookColumn = book.parentElement!;
    const formColumn = quick.parentElement!;

    expect(split.contains(bookColumn)).toBe(true);
    expect(split.contains(formColumn)).toBe(true);
    expect(bookColumn.nextElementSibling).toBe(formColumn);
    for (const column of [bookColumn, formColumn]) {
      expect(column.className).toContain("min-w-0");
    }

    expect(quick.className).toContain("w-full");
    expect(quick.className).toContain("min-w-0");
    const fields = quick.querySelectorAll<HTMLElement>("fieldset")[1]!;
    expect(fields.className).toContain("w-full");
    expect(fields.className).toContain("min-w-0");
    expect(fields.className).toContain("flex-col");
  });

  test("reserves the floating nav chrome below the inline account sections", () => {
    const view = renderShell();
    const scroller = view
      .getByTestId("mobile-trade-screen")
      .querySelector<HTMLElement>("[data-mobile-scroll]")!;
    const sections = view.container.querySelector<HTMLElement>("[data-account-sections]")!;
    const scrollEnd = scroller.querySelector<HTMLElement>("[data-mobile-scroll-end]");

    expect(scroller.className).toContain(
      "pb-[calc(var(--nav-h)+var(--float-inset)+env(safe-area-inset-bottom)+1rem)]",
    );
    expect(scroller.contains(sections)).toBe(true);
    expect(sections.closest("[data-mobile-scroll]")).toBe(scroller);
    expect(sections.className).not.toContain("fixed");
    expect(sections.className).not.toContain("absolute");
    expect(scrollEnd).not.toBeNull();
    expect(scrollEnd?.className).toContain("h-4");
    expect(scrollEnd?.previousElementSibling?.contains(sections)).toBe(true);
    expect(scroller.lastElementChild).toBe(scrollEnd);
  });

  test("the top bar opens indicators and pushes the chart detail without a root menu button", () => {
    const view = renderShell();

    expect(view.queryByRole("button", { name: "More" }) === null).toBe(true);

    fireEvent.click(view.getByRole("button", { name: "Indicators" }));
    expect(view.getByTestId("mobile-chart-panel").dataset.indicatorSheet).toBe("true");

    fireEvent.click(view.getByRole("button", { name: "Chart detail" }));
    expect(screenMode(view)).toBe("focus");
    expect(locationText(view)).toBe("/trade/BTC?view=chart");
    expect(chartMode(view)).toBe("detail");
    expect(view.getByTestId("mobile-orderbook-detail")).not.toBeNull();
    expect(view.queryByTestId("mobile-quick-order") === null).toBe(true);
    expect(view.getByTestId("chart-focus-quick-bar")).not.toBeNull();
    expect(view.container.textContent).toContain("24h High");
    expect(view.container.textContent).toContain("24h Vol USDC");
    expect(view.container.textContent).toContain("$1M");
    expect(chartMounts).toBe(1);

    fireEvent.click(backButton(view));

    expect(screenMode(view)).toBe("unified");
    expect(locationText(view)).toBe("/trade/BTC");
    expect(chartMode(view)).toBe("root");
    expect(chartMounts).toBe(1);
  });

  test("a tap on the root chart pushes the same chart detail instance", () => {
    const view = renderShell();

    fireEvent.click(view.getByRole("button", { name: "Open chart detail" }));

    expect(screenMode(view)).toBe("focus");
    expect(chartMode(view)).toBe("detail");
    expect(chartMounts).toBe(1);
  });

  test("pushes the account and the market picker as pages with back", () => {
    const view = renderShell();

    fireEvent.click(view.getByRole("button", { name: "History" }));
    expect(locationText(view)).toBe("/trade/BTC?view=account");
    expect(view.getByTestId("mobile-account-detail").dataset.entry).toBe("history");
    const base = view
      .getByTestId("mobile-trade-screen")
      .querySelector<HTMLElement>("[data-mobile-scroll]");
    expect(base?.hasAttribute("hidden")).toBe(true);
    expect(base?.style.display).toBe("none");
    fireEvent.click(
      view.getByTestId("mobile-account-detail").querySelector('[aria-label="Back"]')!,
    );
    expect(locationText(view)).toBe("/trade/BTC");
    expect(view.container.querySelector("[data-account-sections]")).not.toBeNull();

    fireEvent.click(view.getByRole("button", { name: /select market/i }));
    expect(locationText(view)).toBe("/trade/BTC?view=picker");
    expect(rowCoins(view)).toEqual(["BTC", "ETH", "PURR/USDC", "SOL"]);
    fireEvent.click(view.baseElement.querySelector('[data-market-row="ETH"]')!);
    expect(locationText(view)).toBe("/trade/ETH");
  });

  test("leaves one visible scroll owner while a pushed view owns the screen", () => {
    for (const pushedView of ["account", "book", "market", "picker"]) {
      const view = renderShell({ view: pushedView });
      const screen = view.getByTestId("mobile-trade-screen");
      const base = screen.querySelector<HTMLElement>("[data-mobile-scroll]")!;
      const layer = screen.querySelector<HTMLElement>("[data-mobile-scroll-pushed]")!;

      expect(base.style.display).toBe("none");
      expect(base.hasAttribute("hidden")).toBe(true);
      expect(layer.style.display).not.toBe("none");
      expect(layer.className).not.toContain("overflow-y-auto");

      const visibleOwners = Array.from(
        screen.querySelectorAll<HTMLElement>("[data-mobile-scroll], [data-mobile-scroll-pushed]"),
      ).filter((node) => node.style.display !== "none");
      expect(visibleOwners).toHaveLength(1);
      expect(visibleOwners[0]).toBe(layer);

      cleanup();
    }
  });

  test("removes the bottom nav from the layout when the chrome is hidden", () => {
    const view = renderDom(
      <MemoryRouter initialEntries={["/trade/BTC?view=account"]}>
        <MobileChromeProvider>
          <PushChromeProbe />
          <MobileNavSlot />
        </MobileChromeProvider>
      </MemoryRouter>,
    );
    const root = view.container.querySelector<HTMLElement>("[data-mobile-nav-root]")!;

    expect(root.style.display).toBe("none");
    expect(root.hasAttribute("hidden")).toBe(true);
  });

  test("a tap on the root order book pushes the book detail with back", () => {
    const view = renderShell();

    fireEvent.click(view.getByRole("button", { name: "Open order book" }));

    expect(locationText(view)).toBe("/trade/BTC?view=book");
    expect(view.getByTestId("mobile-orderbook-detail").dataset.symbol).toBe("BTC");
    fireEvent.click(backButton(view));

    expect(locationText(view)).toBe("/trade/BTC");
    expect(view.container.querySelector("[data-account-sections]")).not.toBeNull();
  });

  test("the market info page renders existing market stats and backs out", () => {
    const view = renderShell({ view: "market" });

    expect(view.getByText("Market info")).not.toBeNull();
    const back = backButton(view);
    expect(back.className).toContain("size-(--control-h)");
    expect(back.className).toContain("hit-area");
    expect(back.className).not.toContain("size-11");
    const text = view.container.textContent ?? "";
    expect(text).toContain("Oracle price");
    expect(text).toContain("$99.50");
    expect(text).toContain("24h Volume");
    expect(text).toContain("$1M");
    expect(text).toContain("Open interest");
    expect(text).toContain("Funding / 8h");
    expect(text).not.toContain("Market cap");

    fireEvent.click(backButton(view));

    expect(locationText(view)).toBe("/trade/BTC");
    expect(screenMode(view)).toBe("unified");
    expect(view.container.querySelector("[data-account-sections]")).not.toBeNull();
  });

  test("keeps the chart and form state across a market switch", () => {
    const view = renderShell();

    fireEvent.click(view.getByRole("button", { name: "Set 1h" }));
    const quick = within(view.getByTestId("mobile-quick-order"));
    fireEvent.click(quick.getByRole("button", { name: /^Sell$/ }));
    fireEvent.change(quick.getByLabelText(/^Size \(/), { target: { value: "2" } });

    view.rerender(shellTree({ asset: ethAsset, symbol: "ETH" }));

    expect(view.getByTestId("mobile-chart-panel").dataset.symbol).toBe("ETH");
    expect(view.getByTestId("mobile-chart-panel").dataset.interval).toBe("1h");

    const nextQuick = within(view.getByTestId("mobile-quick-order"));
    expect(nextQuick.getByRole("button", { name: /^Sell$/ }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect((nextQuick.getByLabelText(/^Size \(/) as HTMLInputElement).value).toBe("2");
    expect(walletMounts.filter((key) => key === TRADE_ORDER_FORM_KEY)).toHaveLength(1);
  });

  test("keeps the chart, book and quick order alive when the price fails", () => {
    const view = renderShell({ priceError: true });

    expect(view.getByRole("alert").textContent).toContain("Couldn't load the price");
    expect(view.getByTestId("mobile-chart-panel")).not.toBeNull();
    expect(view.getByTestId("mobile-orderbook")).not.toBeNull();
    expect(view.getByTestId("mobile-quick-order")).not.toBeNull();

    fireEvent.click(view.getByRole("button", { name: "Retry" }));
    expect(retryPrice).toHaveBeenCalledTimes(1);
    expect(view.getAllByRole("alert").length).toBe(1);
  });

  test("opens margin mode and leverage separately with inline risk across the entry sheet", () => {
    const view = renderShell();
    const quick = within(view.getByTestId("mobile-quick-order"));

    expect(quick.getByRole("button", { name: /^Buy$/ }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(quick.getByRole("button", { name: /^Sell$/ }));
    expect(quick.queryByRole("button", { name: "Advanced" }) === null).toBe(true);

    fireEvent.click(quick.getByRole("button", { name: "Margin mode Cross" }));
    const mode = view.getByRole("dialog");
    expect(mode.dataset.presentation).toBe("sheet");
    expect(mode.dataset.sheet).toBe("margin-mode");
    within(mode).getByRole("button", { name: "Use isolated margin" });
    fireEvent.click(within(mode).getByRole("button", { name: "Close" }));
    expect(view.queryByRole("dialog") === null).toBe(true);

    fireEvent.click(quick.getByRole("button", { name: "Leverage 20x" }));
    const leverage = view.getByRole("dialog");
    expect(leverage.dataset.sheet).toBe("leverage");
    within(leverage).getByRole("spinbutton", { name: "Leverage" });
    fireEvent.click(within(leverage).getByRole("button", { name: "Close" }));
    expect(view.queryByRole("dialog") === null).toBe(true);

    fireEvent.click(quick.getByRole("checkbox", { name: /Reduce Only/ }));
    expect((quick.getByRole("checkbox", { name: /Reduce Only/ }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect(view.queryByRole("dialog") === null).toBe(true);

    fireEvent.click(view.getByRole("button", { name: "Chart detail" }));
    fireEvent.click(
      within(view.getByTestId("chart-focus-quick-bar")).getByRole("button", { name: "Sell" }),
    );

    const sheet = view.getByRole("dialog");
    expect(sheet.dataset.presentation).toBe("sheet");
    expect(sheet.dataset.detent).toBe("full");
    const entry = within(sheet);
    const sideGroup = entry.getByRole("group", { name: "Order side" });
    expect(
      within(sideGroup).getByRole("button", { name: "Sell" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect((entry.getByRole("checkbox", { name: /Reduce Only/ }) as HTMLInputElement).checked).toBe(
      true,
    );
    entry.getByRole("button", { name: "Margin mode Cross" });
    entry.getByRole("button", { name: "Leverage 20x" });
    expect(entry.queryByRole("button", { name: /^Risk/ }) === null).toBe(true);

    fireEvent.click(entry.getByRole("button", { name: /^Close/ }));
    expect(view.queryByRole("dialog") === null).toBe(true);
    expect(walletMounts.filter((key) => key === TRADE_ORDER_FORM_KEY)).toHaveLength(1);
  });

  test("composes the mobile presentation instead of a desktop table", () => {
    const view = renderShell();

    expect(view.container.querySelectorAll("table").length).toBe(0);
    expect(view.queryByTestId("trading-grid") === null).toBe(true);
    expect(view.queryByTestId("trade-dropdown") === null).toBe(true);
  });
});

describe("flat market header", () => {
  test("shows pair, change and two round actions without the old stats block", () => {
    const view = renderHeader();
    const text = view.container.textContent ?? "";
    expect(text).toContain("Bitcoin");
    expect(text).toContain("+2.04%");
    expect(text).not.toContain("Stats");
    expect(text).not.toContain("Open Interest");

    for (const name of ["Indicators", "Chart detail"]) {
      const button = view.getByRole("button", { name });
      expect(button.className).toContain("size-[40px]");
      expect(button.className).toContain("max-h-[40px]");
      expect(button.className).toContain("max-w-[40px]");
      expect(button.className).toContain("p-0");
      expect(button.className).toContain("box-border");
      expect(button.className).toContain("min-h-0");
      expect(button.className).toContain("min-w-0");
      expect(button.className).toContain("hit-area");
      expect(button.className).toContain("[--hit-min:44px]");
      expect(button.className).toContain("rounded-full");
      expect(button.className).not.toContain("size-11");
      expect(button.className).not.toContain("size-14");
      expect(button.className).not.toContain("min-h-11");
      expect(button.className).not.toContain("p-2");
      expect(button.className).not.toContain("absolute");
      expect(button.dataset.mobileIconButton).toBe("primary");
      expect(button.dataset.mobileIconSurface).toBe("glass");
      expect(button.dataset.role).toBe("control");
      const icon = button.querySelector("svg");
      expect(icon?.getAttribute("class")).toContain("size-[18px]");
      expect(icon?.getAttribute("class")).not.toContain("size-5");
      expect(icon?.getAttribute("stroke-width")).toBe("1.75");
    }
    const glassButtons = view.container.querySelectorAll("[data-mobile-icon-surface='glass']");
    expect(glassButtons).toHaveLength(2);
    expect(view.container.querySelectorAll("button svg.size-icon").length).toBe(0);

    const header = view.container.querySelector<HTMLElement>("header[data-mobile-top-bar]")!;
    expect(header.className).toContain("h-[56px]");
    expect("glass" in header.dataset).toBe(false);
    expect(header.className).not.toContain("backdrop-blur");
    expect(view.queryByRole("button", { name: "More" }) === null).toBe(true);

    const selectMarket = view.getByRole("button", { name: "Select market" });
    const change = view.container.querySelector("[data-mobile-change]");
    expect(selectMarket.className).toContain("h-(--control-h)");
    expect(selectMarket.className).toContain("hit-area");
    expect(selectMarket.className).not.toContain("min-h-[44px]");
    expect(change).not.toBeNull();
    expect(change?.parentElement?.contains(selectMarket)).toBe(true);

    fireEvent.click(selectMarket);
    expect(openPicker).toHaveBeenCalledTimes(1);
    fireEvent.click(view.getByRole("button", { name: "Indicators" }));
    expect(openIndicators).toHaveBeenCalledTimes(1);
    fireEvent.click(view.getByRole("button", { name: "Chart detail" }));
    expect(openChart).toHaveBeenCalledTimes(1);

    expect(view.container.querySelectorAll("[data-material]").length).toBe(2);
    expect(view.container.querySelectorAll("[data-glass]").length).toBe(0);
  });

  test("shows the spot change without perp-only stats", () => {
    const view = renderHeader({
      symbol: "PURR/USDC",
      displayName: "Purr",
      isSpot: true,
      price: purrPrice,
      tradeAsset: purrMarket,
    });

    const text = view.container.textContent ?? "";
    expect(text).toContain("Purr");
    expect(text).toContain("+5.26%");
    expect(text).not.toContain("Open Interest");
    expect(text).not.toContain("Funding");
    expect(view.getByRole("button", { name: "Chart detail" })).not.toBeNull();
  });
});

describe("mobile market picker", () => {
  const renderPicker = (): View =>
    renderDom(
      <MobileMarketPickerPage currentSymbol="BTC" onBack={backPicker} onSelect={selectMarket} />,
    );

  test("renders a flat headerless list with real categories and a 40px back button", () => {
    const view = renderPicker();

    expect(view.container.querySelectorAll("table").length).toBe(0);
    expect(view.container.querySelectorAll('[role="columnheader"]').length).toBe(0);
    expect(view.container.querySelectorAll(".table-head").length).toBe(0);
    expect(rowCoins(view)).toEqual(["BTC", "ETH", "PURR/USDC", "SOL"]);

    for (const name of ["All", "Perps", "Spot", "Crypto", "Trending"]) {
      expect(view.getByRole("tab", { name })).not.toBeNull();
    }
    expect(view.queryByRole("tab", { name: "Pre-IP" }) === null).toBe(true);
    expect(view.queryByRole("tab", { name: "Tradfi" }) === null).toBe(true);

    const row = view.baseElement.querySelector<HTMLElement>("[data-picker-row]")!;
    expect(row.className).toContain("grid-cols-[44px_minmax(0,1fr)]");
    expect(row.className).toContain("min-h-[60px]");

    const main = view.baseElement.querySelector<HTMLElement>('[data-market-row="BTC"]')!;
    expect(main.className).toContain("grid-cols-[minmax(0,1fr)_auto]");
    expect(main.className).toContain("min-w-0");
    expect(main.dataset.active).toBe("true");

    const list = view.baseElement.querySelector<HTMLElement>("[data-market-picker-list]")!;
    expect(list.className).toContain("min-w-0");
    expect(list.className).not.toContain("overflow-x-auto");
    expect(view.baseElement.querySelectorAll("[data-glass]").length).toBe(0);

    const back = view.getByRole("button", { name: "Back" });
    expect(back.className).toContain("size-[40px]");
    expect(back.className).not.toContain("size-11");
    fireEvent.click(back);
    expect(backPicker).toHaveBeenCalledTimes(1);
  });

  test("fills the canvas edge to edge with compact chrome and nav clearance", () => {
    const view = renderPicker();
    const page = view.baseElement.querySelector<HTMLElement>("[data-mobile-market-picker-page]")!;
    const scroller = page.querySelector<HTMLElement>("[data-market-picker-scroll]")!;
    const header = page.querySelector<HTMLElement>("header")!;
    const controls = page.querySelector<HTMLElement>("[data-market-picker-controls]")!;
    const filters = controls.lastElementChild as HTMLElement;
    const search = view.getByRole("searchbox", { name: /search markets/i });
    const list = page.querySelector<HTMLElement>("[data-market-picker-list]")!;
    const rows = Array.from(page.querySelectorAll<HTMLElement>("[data-picker-row]"));
    const lastRow = rows.at(-1)!;

    expect(page.className).toContain("w-full");
    expect(page.className).toContain("h-full");
    expect(page.className).toContain("min-h-0");
    expect(page.className).toContain("pt-[env(safe-area-inset-top)]");
    expect(page.className).not.toContain("rounded");
    expect(page.className).not.toContain("px-(--app-page-pad)");
    expect(page.className).not.toContain("p-(--app-page-pad)");

    expect(header.className).toContain("h-14");
    expect(search.className).toContain("h-control");
    expect(search.className).not.toContain("h-11");
    expect(search.closest("label")?.className).toContain("min-h-(--hit-min)");
    const category = view.getByRole("tab", { name: "All" });
    expect(category.className).toContain("h-(--control-h)");
    expect(category.className).toContain("hit-area");
    expect(category.className).not.toContain("h-11");
    const sort = view.getByRole("button", { name: /^sort:/i });
    expect(sort.className).toContain("h-(--control-h)");
    expect(sort.className).toContain("hit-area");
    expect(sort.className).not.toContain("h-11");
    expect(controls.className).toContain("gap-2");
    expect(controls.className).toContain("pt-1");
    expect(controls.className).toContain("pb-2");
    expect(filters.className).toContain("gap-2");

    expect(scroller.className).toContain(
      "pb-[calc(var(--nav-h)+var(--float-inset)+env(safe-area-inset-bottom)+1rem)]",
    );
    expect(scroller.firstElementChild).toBe(controls);
    expect(scroller.lastElementChild).toBe(list);
    expect(scroller.contains(lastRow)).toBe(true);
    expect(lastRow.className).toContain("min-h-[60px]");
    expect(lastRow.className).toContain("border-b");
    expect(lastRow.querySelector("[data-picker-star]")).not.toBeNull();
  });

  test("hosts the picker as a full-bleed layer while other pushed pages keep their surface", () => {
    const picker = renderShell({ view: "picker" });
    const layer = picker.container.querySelector<HTMLElement>(
      '[data-mobile-scroll-pushed][data-view="picker"]',
    )!;

    expect(layer.className).toContain("-mx-[var(--app-page-pad)]");
    expect(layer.className).toContain("-mt-[max(0.75rem,env(safe-area-inset-top))]");
    expect(layer.className).not.toContain("bg-(--surface-canvas)");
    expect(layer.className).not.toContain("rounded");
    expect(layer.className).not.toMatch(/(?:^|\s)p[xytblrse]?-(?:\[|\(|\d)/);

    const page = layer.querySelector<HTMLElement>("[data-mobile-market-picker-page]")!;
    expect(page.className).toContain("w-full");
    expect(page.className).toContain("h-full");

    const account = renderShell({ view: "account" });
    const accountLayer = account.container.querySelector<HTMLElement>(
      '[data-mobile-scroll-pushed][data-view="account"]',
    )!;
    expect(accountLayer.className).toContain("bg-(--surface-canvas)");
    expect(accountLayer.className).not.toContain("-mx-[var(--app-page-pad)]");
  });

  test("shows symbol, real leverage, volume, open interest, price and signed change", () => {
    const view = renderPicker();
    const btc = view.baseElement.querySelector<HTMLElement>('[data-market-row="BTC"]')!;
    const btcChange = btc.querySelector<HTMLElement>("[data-picker-change]")!;

    expect(btc.textContent).toContain("BTC-USDC");
    expect(btc.textContent).toContain("10x");
    expect(btc.textContent).toContain("Vol $1M");
    expect(btc.textContent).toContain("OI 500.00");
    expect(btc.textContent).toContain("$100.00");
    expect(btc.textContent).toContain("+0.00%");
    expect(btcChange.className).toContain("text-gain");
    expect(btcChange.className).toContain("tabular-nums");

    const purr = view.baseElement.querySelector<HTMLElement>('[data-market-row="PURR/USDC"]')!;
    expect(purr.textContent).toContain("Vol $500K");
    expect(purr.textContent).not.toContain("1x");
    expect(purr.textContent).not.toContain("OI ");
  });

  test("filters by search and real categories and sorts from the compact control", async () => {
    const view = renderPicker();
    const search = view.getByRole("searchbox", { name: /search markets/i }) as HTMLInputElement;

    await setSearchValue(search, "SOL");
    await waitFor(() => {
      expect(rowCoins(view)).toEqual(["SOL"]);
    });
    await setSearchValue(search, "");
    await waitFor(() => {
      expect(rowCoins(view)).toEqual(["BTC", "ETH", "PURR/USDC", "SOL"]);
    });

    fireEvent.click(view.getByRole("tab", { name: "Spot" }));
    await waitFor(() => {
      expect(rowCoins(view)).toEqual(["PURR/USDC"]);
    });

    fireEvent.click(view.getByRole("tab", { name: "Crypto" }));
    await waitFor(() => {
      expect(rowCoins(view)).toEqual(["BTC", "ETH", "SOL"]);
    });

    fireEvent.click(view.getByRole("tab", { name: "All" }));
    await waitFor(() => {
      expect(rowCoins(view).length).toBe(4);
    });

    fireEvent.click(view.getByRole("button", { name: /^sort:/i }));
    const sortSheet = view.getByRole("dialog");
    expect(sortSheet.dataset.presentation).toBe("sheet");
    expect(sortSheet.dataset.detent).toBe("compact");
    expect(sortSheet.dataset.glass).toBe("thick");
    fireEvent.click(
      within(sortSheet).getByRole("radio", {
        name: "24h change: high to low",
      }),
    );
    await waitFor(() => {
      expect(rowCoins(view)[0]).toBe("ETH");
    });
    expect(view.queryByRole("dialog") === null).toBe(true);
    expect(view.getByRole("button", { name: "Sort: 24h change: high to low" })).not.toBeNull();

    fireEvent.click(view.getByRole("button", { name: /^sort:/i }));
    fireEvent.click(
      within(view.getByRole("dialog")).getByRole("radio", {
        name: "24h change: low to high",
      }),
    );
    await waitFor(() => {
      expect(rowCoins(view)[0]).toBe("SOL");
    });

    await setSearchValue(search, "zzz");
    await waitFor(() => {
      expect(view.getByText("No results")).not.toBeNull();
    });
  });

  test("stars without navigating and selects a market on row tap", () => {
    const view = renderPicker();
    const star = view.getByRole("button", { name: "Add ETH to watchlist" });

    expect(star.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(star);
    expect(
      view.getByRole("button", { name: "Remove ETH from watchlist" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(selectMarket).not.toHaveBeenCalled();

    fireEvent.click(view.baseElement.querySelector('[data-market-row="ETH"]')!);
    expect(selectedCoin(selectMarket.mock.calls[0]?.[0])).toBe("ETH");
  });
});

describe("asset detail route integration", () => {
  test("compact renders the flat screen and expanded keeps the desktop composition", () => {
    formFactor = "compact";
    const view = renderDom(routeTree());

    expect(screenMode(view)).toBe("unified");
    expect(view.getByTestId("mobile-chart-panel").dataset.symbol).toBe("BTC");
    expect(view.queryByRole("tab", { name: "Chart" }) === null).toBe(true);
    expect(view.queryByTestId("desktop-asset-content") === null).toBe(true);
    expect(view.queryByTestId("trading-grid") === null).toBe(true);
    expect(view.queryByTestId("trade-dropdown") === null).toBe(true);
    expect(initCalls).toBe(1);

    formFactor = "expanded";
    view.rerender(routeTree());

    const desktop = view.getByTestId("desktop-asset-content");
    expect(desktop.dataset.symbol).toBe("BTC");
    expect(desktop.dataset.price).toBe("100");
    expect(desktop.dataset.priceError).toBe("false");
    expect(desktop.contains(view.getByTestId("trading-grid"))).toBe(true);
    expect(view.queryByTestId("mobile-trade-screen") === null).toBe(true);
    expect(view.queryByTestId("mobile-chart-panel") === null).toBe(true);
    expect(view.getByTestId("trading-grid").textContent).toBe("BTC");
    expect(view.getByTestId("trade-dropdown").textContent).toBe("BTC");
    expect(initCalls).toBe(1);

    formFactor = "compact";
    view.rerender(routeTree());

    expect(view.getByTestId("mobile-trade-screen")).not.toBeNull();
    expect(view.queryByTestId("desktop-asset-content") === null).toBe(true);
    expect(view.queryByTestId("trading-grid") === null).toBe(true);
    expect(initCalls).toBe(1);
  });
});
