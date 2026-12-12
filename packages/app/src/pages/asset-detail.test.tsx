/// <reference types="bun-types" />
import "../../test/setup";
import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter, Route, Routes } from "react-router";

import { ErrorBoundary, RouteErrorFallback } from "@/components/error-boundary";
import { ApiError } from "@/lib/api-error";
import { defaultInstrumentPath, refreshTokenPath } from "@/lib/route-registry";
import { api, type MarketPrice } from "@/services/api";
import { useAuthStore } from "@/stores/use-auth-store";

import { stubModule } from "../../test/isolate";

import { resolveAssetView } from "./asset-detail-view";

const ticker = (overrides: Partial<MarketPrice>): MarketPrice => ({
  symbol: "BTC",
  price: 0,
  change24h: 0,
  volume24h: 0,
  openInterest: 0,
  funding: 0,
  markPx: 0,
  midPx: 0,
  prevDayPx: 0,
  timestamp: new Date(0),
  ...overrides,
});

// 401/500 answer with no ticker data: the shape that used to replace the whole
// page with the error screen.
let priceStatus: 401 | 500 = 401;
let priceRefetches = 0;

const retryPrice = (): Promise<void> => {
  priceRefetches += 1;
  return Promise.resolve();
};

// The real namespaces are snapshotted before their mocks register: bun keeps one
// module registry per run, so a partial mock would erase exports other files use.
const realAssetPrice = await import("@/features/asset-detail/hooks/use-asset-price");
const realAnnotations = await import("@/features/trade/hooks/use-trade-annotation");
const realLogo = await import("@/features/trade/hooks/use-hyperliquid-symbol-logo");
const realTradeList = await import("@/features/trade/hooks/use-trade-list");
const realStore = await import("@/stores/use-market-data-store");
const realStoreApi = realStore.useMarketDataStore;
type MarketDataState = ReturnType<typeof realStoreApi.getState>;

// The page only asks the store for a client. Handing it the existing one keeps
// the real factory from binding its tab-lifetime resume probe to this document.
const readStoreState = (): MarketDataState => {
  const state = realStoreApi.getState();
  return {
    ...state,
    initializeStreamClient: () =>
      state.marketStreamClient as NonNullable<MarketDataState["marketStreamClient"]>,
  };
};

const mockedStoreApi = Object.assign(
  (selector: (state: MarketDataState) => unknown) => realStoreApi(selector),
  realStoreApi,
  { getState: readStoreState },
);

const answerPriceQuery = () => {
  const error = new Error(`Request failed with status ${priceStatus}`);
  return {
    data: undefined,
    error,
    refetch: retryPrice,
    state: { status: "error" as const, error },
  };
};

// The grid owns chart/orderbook/trades; it is stubbed so the assertion is about
// "is the grid still mounted", not about canvas or wallet wiring.
const TradingGridStub = ({ symbol }: { readonly symbol: string }) =>
  createElement(
    "div",
    { id: "trading-grid" },
    createElement("span", null, symbol),
    createElement("div", { id: "chart" }),
    createElement("div", { id: "orderbook" }),
    createElement("div", { id: "trades" }),
    createElement("div", { id: "orderform" }),
  );

const TradeDropdownStub = ({ currentSymbol }: { readonly currentSymbol: string }) =>
  createElement("span", { id: "trade-dropdown" }, currentSymbol);

const tradingGrid = stubModule(
  await import("@/features/asset-detail/components/asset-trading-grid"),
  () => ({ AssetTradingGrid: TradingGridStub }),
);

const tradeDropdown = stubModule(
  await import("@/features/trade/components/trade-dropdown"),
  () => ({
    TradeDropdown: TradeDropdownStub,
  }),
);

const assetPrice = stubModule(realAssetPrice, () => ({
  useAssetPrice: answerPriceQuery,
}));

const tradeAnnotation = stubModule(realAnnotations, () => ({
  useTradeAnnotation: () => ({ data: undefined }),
}));

const symbolLogo = stubModule(realLogo, () => ({
  useHyperliquidSymbolLogo: () => ({ data: undefined }),
}));

const tradeList = stubModule(realTradeList, () => ({
  useTradeList: () => ({ data: undefined }),
}));

const marketDataStore = stubModule(realStore, () => ({
  useMarketDataStore: mockedStoreApi,
}));

const { AssetDetail } = await import("./asset-detail");
const { cleanup, fireEvent, renderDom } = await import("../../test/render");

function renderAssetRoute() {
  return renderDom(
    createElement(
      MemoryRouter,
      { initialEntries: [defaultInstrumentPath()] },
      createElement(
        Routes,
        null,
        createElement(Route, { path: "/trade/:symbol", element: createElement(AssetDetail) }),
      ),
    ),
  );
}

function renderTradeRouteWithBoundary() {
  return renderDom(
    <MemoryRouter initialEntries={[defaultInstrumentPath()]}>
      <ErrorBoundary fallback={<RouteErrorFallback />}>
        <Routes>
          <Route path="/trade/:symbol" element={<AssetDetail />} />
        </Routes>
      </ErrorBoundary>
    </MemoryRouter>,
  );
}

afterAll(() => {
  tradingGrid.restore();
  tradeDropdown.restore();
  assetPrice.restore();
  tradeAnnotation.restore();
  symbolLogo.restore();
  tradeList.restore();
  marketDataStore.restore();
});

// A pending ticker yields `undefined` data; that must not become the skeleton or
// the error page, or the asset page waits behind one request again.
describe("asset-detail render guard", () => {
  test("paints from the route params while the ticker has not resolved", () => {
    const view = resolveAssetView("BTC");

    expect(view).not.toBeNull();
    expect(view?.symbol).toBe("BTC");
    expect(view?.price.price).toBe(0);
    expect(view?.price.markPx).toBe(0);
  });

  test("keeps the route identity and takes the ticker price once it lands", () => {
    const resolved = ticker({ price: 104_250, markPx: 104_300, change24h: 1.4 });

    expect(resolveAssetView("BTC", resolved)?.price).toBe(resolved);
    expect(resolveAssetView("BTC", resolved)?.symbol).toBe("BTC");
  });

  test("still reports no view when the route carries no symbol", () => {
    expect(resolveAssetView("")).toBeNull();
    expect(resolveAssetView("", ticker({}))).toBeNull();
  });
});

describe("asset-detail ticker failure scoping", () => {
  afterEach(() => {
    cleanup();
    priceStatus = 401;
    priceRefetches = 0;
  });

  test("a 401 ticker failure keeps the chart, orderbook and trades mounted", () => {
    priceStatus = 401;
    const view = renderAssetRoute();

    const alerts = view.getAllByRole("alert");
    expect(alerts).toHaveLength(1);
    const priceRegion = alerts[0]!;
    expect(priceRegion.textContent).toContain("Couldn't load the price");
    expect(priceRegion.closest("header")).not.toBeNull();

    expect(view.container.querySelector("#chart")).not.toBeNull();
    expect(view.container.querySelector("#orderbook")).not.toBeNull();
    expect(view.container.querySelector("#trades")).not.toBeNull();

    const text = view.container.textContent ?? "";
    expect(text).not.toContain("Unable to load data");
    expect(text).not.toContain("Check your connection and try again");

    fireEvent.click(view.getByRole("button", { name: "Retry" }));
    expect(priceRefetches).toBe(1);
  });

  test("a 500 ticker failure shows the same scoped retry", () => {
    priceStatus = 500;
    const view = renderAssetRoute();

    const alerts = view.getAllByRole("alert");
    expect(alerts).toHaveLength(1);
    expect(alerts[0]!.textContent).toContain("Couldn't load the price");
    view.getByRole("button", { name: "Retry" });

    expect(view.container.querySelector("#trading-grid")).not.toBeNull();
    expect(view.container.textContent ?? "").not.toContain("Check your connection and try again");
  });
});

describe("public trade under a 401 refresh", () => {
  const originalFetch = globalThis.fetch;
  const fetchCalls: string[] = [];

  const answerUnauthorized = (input: RequestInfo | URL): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    fetchCalls.push(url);
    if (
      url.includes(refreshTokenPath()) ||
      url.includes("/api/ticker") ||
      url.includes("/api/markets")
    ) {
      return Promise.resolve(
        new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }),
      );
    }
    return Promise.resolve(Response.json({}));
  };

  beforeEach(() => {
    fetchCalls.length = 0;
    priceStatus = 401;
    priceRefetches = 0;
    useAuthStore.setState({
      token: "stale-token",
      isAuthenticated: true,
      isLoading: true,
      user: null,
      hasLinkedWallet: false,
    });
    globalThis.fetch = Object.assign(answerUnauthorized, {
      preconnect: (_url: string | URL) => {},
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    cleanup();
    priceStatus = 401;
    priceRefetches = 0;
    useAuthStore.setState({
      token: null,
      isAuthenticated: false,
      isLoading: false,
      user: null,
      hasLinkedWallet: false,
    });
  });

  test("a refresh 401 still paints the public trade shell", async () => {
    const cancel = useAuthStore.getState().initialize();
    await waitFor(() => {
      expect(useAuthStore.getState().isLoading).toBe(false);
    });
    cancel();

    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);

    const view = renderTradeRouteWithBoundary();
    await waitFor(() => {
      expect(view.getByText(/Couldn't load the price/)).toBeDefined();
    });

    expect(view.queryByText("Something went wrong")).toBeNull();
    expect(view.container.textContent ?? "").not.toContain("Something went wrong");
    for (const id of ["trading-grid", "chart", "orderbook", "trades", "orderform"]) {
      expect(view.container.querySelector(`#${id}`)).not.toBeNull();
    }
    expect(view.container.querySelector("#trade-dropdown")).not.toBeNull();

    expect(fetchCalls.filter((url) => url.endsWith(refreshTokenPath()))).toHaveLength(1);
  });

  test("a public markets 401 keeps the session and never refreshes", async () => {
    const failure = await api.getMarkets().then(
      () => null,
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(ApiError);
    if (!(failure instanceof ApiError)) throw new Error("expected an ApiError");
    expect(failure.status).toBe(401);
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(fetchCalls.filter((url) => url.endsWith(refreshTokenPath()))).toHaveLength(0);
  });
});
