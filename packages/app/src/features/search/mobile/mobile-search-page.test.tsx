/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { AggregatedMarket } from "@0xsignal/shared";
import { act, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";

import * as connectWalletLoader from "@/components/connect-wallet-loader";
import { MobileChromeProvider, useMobileChrome } from "@/layouts/mobile/mobile-shell";
import { CONNECT_WALLET_KEYS, useAppStore, type ConnectWalletKey } from "@/stores/use-app-store";

import { market } from "@/test/fixtures";
import { stubModule } from "../../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../../test/render";

const btcMarket = market({
  coin: "BTC",
  rawCoin: "BTC",
  displaySymbol: "BTC-USDC",
  name: "BTC",
  markPx: "100",
  prevDayPx: "98",
  dayNtlVlm: "2000000",
  openInterest: "500",
});
const ethMarket = market({
  coin: "ETH",
  rawCoin: "ETH",
  displaySymbol: "ETH-USDC",
  name: "ETH",
  markPx: "150",
  prevDayPx: "100",
  dayNtlVlm: "900000",
  openInterest: "300",
});
const solMarket = market({
  coin: "SOL",
  rawCoin: "SOL",
  displaySymbol: "SOL-USDC",
  name: "SOL",
  markPx: "50",
  prevDayPx: "60",
  dayNtlVlm: "800000",
  openInterest: "200",
});
let marketList: readonly AggregatedMarket[] = [btcMarket, ethMarket, solMarket];
const baseMarketList = marketList;
const MANY_MARKET_COUNT = 75;
const manyMarkets: readonly AggregatedMarket[] = Array.from(
  { length: MANY_MARKET_COUNT },
  (_, index) => {
    const code = `COIN${String(index).padStart(3, "0")}`;
    return market({
      coin: code,
      rawCoin: code,
      displaySymbol: `${code}-USDC`,
      name: code,
      markPx: "100",
      prevDayPx: "100",
      dayNtlVlm: String(1_000_000 + index * 1_000),
      openInterest: "10",
      assetId: index,
    });
  },
);
const noop = (): void => undefined;

const tradeListModule = await import("@/features/trade/hooks/use-trade-list");
const tradeListScope = stubModule(tradeListModule, () => ({
  useTradeList: () => ({
    data: { assets: marketList },
    state: { status: "ready", data: { assets: marketList }, stale: false },
    isLoading: false,
    isPending: false,
    isError: false,
    error: null,
    refetch: noop,
  }),
}));

const walletEntries: ConnectWalletKey[] = [];
let warmCalls = 0;
const realOpenConnectWallet = connectWalletLoader.openConnectWallet;
const walletScope = stubModule(connectWalletLoader, () => ({
  openConnectWallet: (key: ConnectWalletKey) => {
    walletEntries.push(key);
    realOpenConnectWallet(key);
  },
  warmConnectDialog: () => {
    warmCalls += 1;
  },
}));

const { MobileSearchPage } = await import("./mobile-search-page");
const { MobileMarketPickerPage } =
  await import("@/features/asset-detail/mobile/mobile-market-picker-page");
const { MARKET_ROW_WINDOW_SIZE } =
  await import("@/features/asset-detail/mobile/market-picker/market-picker-list");

function LocationProbe() {
  const { pathname } = useLocation();
  return <output data-testid="location">{pathname}</output>;
}

function ChromeProbe() {
  const { hidden } = useMobileChrome();
  return <output data-testid="chrome">{hidden ? "hidden" : "shown"}</output>;
}

function Harness({ showPage = true }: { readonly showPage?: boolean }) {
  return (
    <MemoryRouter initialEntries={["/search"]}>
      <MobileChromeProvider>
        {showPage ? <MobileSearchPage /> : null}
        <ChromeProbe />
        <LocationProbe />
      </MobileChromeProvider>
    </MemoryRouter>
  );
}

type View = ReturnType<typeof renderDom>;

const locationOf = (view: View): string => view.getByTestId("location").textContent ?? "";
const chromeOf = (view: View): string => view.getByTestId("chrome").textContent ?? "";
const rowCoins = (view: View): string[] =>
  [...view.container.querySelectorAll<HTMLElement>("[data-market-row]")].map(
    (row) => row.dataset.marketRow ?? "",
  );
const pageIds = (view: View): string[] =>
  [...view.container.querySelectorAll<HTMLElement>("[data-page]")].map(
    (row) => row.dataset.page ?? "",
  );
const sectionIds = (view: View): string[] =>
  [...view.container.querySelectorAll<HTMLElement>("[data-search-section]")].map(
    (section) => section.dataset.searchSection ?? "",
  );
const showMoreButton = (view: View): HTMLElement | null =>
  view.container.querySelector<HTMLElement>("[data-show-more]");
const ALL_PAGE_IDS = [
  "/trade",
  "/portfolio",
  "/whales",
  "/calendar",
  "/alerts",
  "/settings",
  "wallet",
];
const PAGE_SUBTITLES = [
  ["/trade", "Home", "Charts, order book and quick trade"],
  ["/portfolio", "Portfolio", "Positions, orders and performance"],
  ["/whales", "Whales", "Large-wallet flow and open positions"],
  ["/calendar", "Calendar", "Listings, unlocks and market events"],
  ["/alerts", "Alerts", "Price and event notifications"],
  ["/settings", "Settings", "Appearance, layout and preferences"],
  ["wallet", "Wallet", "Connect and manage the session wallet"],
] as const;

async function setInputValue(input: HTMLInputElement, value: string): Promise<void> {
  if (document.activeElement !== input) {
    fireEvent.focus(input);
    await Promise.resolve();
  }
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input) as object, "value")?.set?.call(
    input,
    value,
  );
  fireEvent.focusIn(input);
  fireEvent.keyUp(input);
  fireEvent.change(input);
  await Promise.resolve();
}

const originalInnerHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
const originalViewport = Object.getOwnPropertyDescriptor(window, "visualViewport");
const viewportListeners = new Set<() => void>();
let viewportHeight = 800;
const viewport = {
  get height(): number {
    return viewportHeight;
  },
  offsetTop: 0,
  addEventListener: (_type: string, listener: () => void) => {
    viewportListeners.add(listener);
  },
  removeEventListener: (_type: string, listener: () => void) => {
    viewportListeners.delete(listener);
  },
};

async function setViewportHeight(next: number): Promise<void> {
  viewportHeight = next;
  await act(async () => {
    for (const listener of viewportListeners) listener();
  });
}

beforeEach(() => {
  marketList = baseMarketList;
  viewportHeight = 800;
  walletEntries.length = 0;
  warmCalls = 0;
  useAppStore.setState({ connectWalletOpen: {} });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    writable: true,
    value: 800,
  });
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    writable: true,
    value: viewport as unknown as VisualViewport,
  });
});

afterEach(() => {
  cleanup();
  useAppStore.setState({ connectWalletOpen: {} });
});

afterAll(() => {
  tradeListScope.restore();
  walletScope.restore();
  if (originalInnerHeight === undefined) Reflect.deleteProperty(window, "innerHeight");
  else Object.defineProperty(window, "innerHeight", originalInnerHeight);
  if (originalViewport === undefined) Reflect.deleteProperty(window, "visualViewport");
  else Object.defineProperty(window, "visualViewport", originalViewport);
});

describe("mobile search page", () => {
  test("renders the header, unified sections, live rows and the floating bottom bar", () => {
    const view = renderDom(<Harness />);

    expect(view.container.querySelector("[data-mobile-search-page]")).not.toBeNull();
    expect(view.getByRole("heading", { name: "Search" })).toBeDefined();
    expect(view.getByRole("button", { name: "Back" })).toBeDefined();
    expect(view.queryByRole("tablist")).toBeNull();
    expect(view.queryByRole("tab")).toBeNull();

    expect(sectionIds(view)).toEqual(["pages", "markets"]);
    expect(view.getByRole("heading", { name: "Pages" })).toBeDefined();
    expect(view.getByRole("heading", { name: "Markets" })).toBeDefined();
    expect(pageIds(view)).toEqual(ALL_PAGE_IDS);
    expect(rowCoins(view)).toEqual(["BTC", "ETH", "SOL"]);

    const cards = [...view.container.querySelectorAll<HTMLElement>("[data-search-card]")];
    expect(cards).toHaveLength(2);
    for (const card of cards) {
      expect(card.className).toContain("rounded-(--radius-panel)");
      expect(card.className).toContain("bg-(--surface-elevated)");
      expect(card.className).toContain("overflow-hidden");
      expect(card.className).not.toContain("backdrop");
    }
    expect(
      view.container.querySelectorAll(
        "[data-search-card] [data-material], [data-search-card] [data-glass]",
      ),
    ).toHaveLength(0);

    const pagesCard = view.container.querySelector<HTMLElement>(
      '[data-search-section="pages"] [data-search-card]',
    )!;
    const marketsCard = view.container.querySelector<HTMLElement>(
      '[data-search-section="markets"] [data-search-card]',
    )!;
    const pageRows = [...pagesCard.querySelectorAll<HTMLElement>("[data-search-row]")];
    const marketRows = [...marketsCard.querySelectorAll<HTMLElement>("[data-search-row]")];
    expect(pageRows).toHaveLength(ALL_PAGE_IDS.length);
    expect(marketRows).toHaveLength(3);
    for (const row of [...pageRows, ...marketRows]) {
      expect(row.className).toContain("after:inset-x-(--space-3)");
      expect(row.className).toContain("after:bg-(--border-subtle)");
      expect(row.className).toContain("last:after:hidden");
    }
    expect(marketsCard.querySelectorAll("[data-picker-row]")).toHaveLength(3);
    for (const sectionId of ["pages", "markets"] as const) {
      const heading = view.container.querySelector<HTMLElement>(
        `[data-search-section="${sectionId}"] h2`,
      )!;
      expect(heading.className).toContain("uppercase");
      expect(heading.className).toContain("text-muted-foreground");
    }
    expect(
      view.container.querySelector<HTMLElement>("[data-mobile-search-results]")?.className,
    ).toContain("pb-(--mobile-scroll-pad)");
    const btc = view.container.querySelector<HTMLElement>('[data-market-row="BTC"]')!;
    expect(btc.textContent).toContain("BTC-USDC");
    expect(btc.textContent).toContain("Vol $2M");
    expect(btc.textContent).toContain("OI 500.00");
    expect(btc.textContent).toContain("$100.00");
    expect(btc.textContent).toContain("+2.04%");
    const btcChange = btc.querySelector<HTMLElement>("[data-picker-change]")!;
    expect(btcChange.dataset.pickerChange).toBe("gain");
    expect(btcChange.className).toContain("text-gain");

    const sol = view.container.querySelector<HTMLElement>('[data-market-row="SOL"]')!;
    expect(sol.textContent).toContain("-16.67%");
    expect(sol.querySelector<HTMLElement>("[data-picker-change]")!.className).toContain(
      "text-loss",
    );

    const bar = view.container.querySelector<HTMLElement>('[data-slot="mobile-search-bar"]')!;
    expect(bar.className).toContain("fixed");
    expect(bar.className).toContain("inset-x-(--float-inset)");
    expect(bar.className).toContain("bottom-(--nav-bottom)");
    expect(bar.className).toContain("z-(--z-nav)");
    expect(bar.style.bottom).toBe("");
    const pill = bar.querySelector<HTMLElement>('[data-slot="mobile-search-pill"]')!;
    expect(pill.className).toContain("rounded-(--nav-r)");
    expect(pill.className).toContain("bg-(--surface-elevated)");
    expect(pill.className).toContain("shadow-(--shadow-e2)");
    expect(pill.className).toContain("focus-within");
    expect(pill.className).not.toContain("backdrop");
    expect(bar.querySelectorAll("[data-material], [data-glass]").length).toBe(0);

    const input = view.getByRole("searchbox", {
      name: "Search markets and pages",
    }) as HTMLInputElement;
    expect(input.placeholder).toBe("Search markets and pages");
    expect(input.className).toContain("appearance-none");
    expect(input.className).toContain("border-0");
    expect(input.className).toContain("bg-transparent");
    expect(input.className).toContain("shadow-none");
    expect(input.className).toContain("p-0");
    expect(input.className).toContain("h-full");
    expect(input.className).toContain("placeholder:text-muted-foreground");
    expect(input.className).toContain("[&::-webkit-search-cancel-button]:appearance-none");
    expect(input.className).not.toContain("bg-(--input-fill)");
    expect(input.dataset.shape).toBeUndefined();
    expect(document.activeElement).toBe(input);
  });

  test("hides the mobile chrome while mounted and restores it on unmount", () => {
    const view = renderDom(<Harness />);

    expect(chromeOf(view)).toBe("hidden");

    view.rerender(<Harness showPage={false} />);
    expect(chromeOf(view)).toBe("shown");
  });

  test("back falls back to the default market when there is no history", () => {
    const view = renderDom(<Harness />);

    fireEvent.click(view.getByRole("button", { name: "Back" }));
    expect(locationOf(view)).toBe("/trade/BTC");
  });

  test("selecting a market navigates to its trade route and stars toggle locally", () => {
    const view = renderDom(<Harness />);
    const star = view.getByRole("button", { name: "Add ETH to watchlist" });

    expect(star.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(star);
    expect(
      view.getByRole("button", { name: "Remove ETH from watchlist" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(locationOf(view)).toBe("/search");

    fireEvent.click(view.container.querySelector<HTMLElement>('[data-market-row="ETH"]')!);
    expect(locationOf(view)).toBe("/trade/ETH");
  });

  test("filters pages and markets with the same query, clears and cancels", async () => {
    const view = renderDom(<Harness />);
    const input = view.getByRole("searchbox", {
      name: "Search markets and pages",
    }) as HTMLInputElement;

    await setInputValue(input, "btc");
    await waitFor(() => {
      expect(rowCoins(view)).toEqual(["BTC"]);
    });
    expect(pageIds(view)).toEqual([]);
    expect(sectionIds(view)).toEqual(["markets"]);

    fireEvent.click(view.getByRole("button", { name: "Clear search" }));
    await waitFor(() => {
      expect(rowCoins(view)).toEqual(["BTC", "ETH", "SOL"]);
    });
    expect(input.value).toBe("");
    expect(pageIds(view)).toEqual(ALL_PAGE_IDS);
    expect(sectionIds(view)).toEqual(["pages", "markets"]);
    expect(view.queryByRole("button", { name: "Clear search" })).toBeNull();

    await setInputValue(input, "btc");
    await waitFor(() => {
      expect(rowCoins(view)).toEqual(["BTC"]);
    });
    fireEvent.click(view.getByRole("button", { name: "Cancel search" }));
    await waitFor(() => {
      expect(input.value).toBe("");
    });
    expect(rowCoins(view)).toEqual(["BTC", "ETH", "SOL"]);
    expect(pageIds(view)).toEqual(ALL_PAGE_IDS);
    expect(document.activeElement).not.toBe(input);
    expect(view.queryByRole("button", { name: "Cancel search" })).toBeNull();

    await setInputValue(input, "set");
    await waitFor(() => {
      expect(pageIds(view)).toEqual(["/settings"]);
    });
    expect(sectionIds(view)).toEqual(["pages"]);
    expect(rowCoins(view)).toEqual([]);

    await setInputValue(input, "portfolio");
    await waitFor(() => {
      expect(pageIds(view)).toEqual(["/portfolio"]);
    });
    expect(sectionIds(view)).toEqual(["pages"]);

    await setInputValue(input, "zzz");
    await waitFor(() => {
      expect(view.getByText("No results")).toBeDefined();
    });
    expect(pageIds(view)).toEqual([]);
    expect(rowCoins(view)).toEqual([]);
    expect(sectionIds(view)).toEqual([]);
  });

  test("escape clears a query and blurs the input when already empty", async () => {
    const view = renderDom(<Harness />);
    const input = view.getByRole("searchbox", {
      name: "Search markets and pages",
    }) as HTMLInputElement;

    await setInputValue(input, "btc");
    await waitFor(() => {
      expect(rowCoins(view)).toEqual(["BTC"]);
    });

    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() => {
      expect(input.value).toBe("");
    });
    expect(rowCoins(view)).toEqual(["BTC", "ETH", "SOL"]);
    expect(document.activeElement).toBe(input);
    expect(view.queryByRole("button", { name: "Clear search" })).toBeNull();

    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() => {
      expect(document.activeElement).not.toBe(input);
    });
    expect(view.queryByRole("button", { name: "Cancel search" })).toBeNull();
  });

  test("the cancel control hides when the bar is idle and empty", () => {
    const view = renderDom(<Harness />);
    const input = view.getByRole("searchbox", {
      name: "Search markets and pages",
    }) as HTMLInputElement;

    expect(view.getByRole("button", { name: "Cancel search" })).toBeDefined();
    fireEvent.blur(input);
    expect(view.queryByRole("button", { name: "Cancel search" })).toBeNull();
    fireEvent.focus(input);
    expect(view.getByRole("button", { name: "Cancel search" })).toBeDefined();
  });

  test("the Pages section lists all destinations in order with subtitles and navigates", () => {
    const view = renderDom(<Harness />);

    expect(pageIds(view)).toEqual(ALL_PAGE_IDS);
    for (const [id, label, subtitle] of PAGE_SUBTITLES) {
      const row = view.container.querySelector<HTMLElement>(`[data-page="${id}"]`)!;
      expect(row.textContent).toContain(label);
      expect(row.textContent).toContain(subtitle);
      const icons = row.querySelectorAll("svg");
      expect(icons).toHaveLength(2);
      expect(icons[0]!.getAttribute("aria-hidden")).toBe("true");
      expect(icons[1]!.getAttribute("aria-hidden")).toBe("true");
      expect(icons[1]!.getAttribute("class")).toContain("size-icon-sm");
      expect(row.lastElementChild).toBe(icons[1]!);
    }

    const tradeRow = view.container.querySelector<HTMLElement>('[data-page="/trade"]')!;
    expect(tradeRow.className).toContain("min-h-[4rem]");
    expect(tradeRow.className).toContain("px-(--space-3)");
    expect(tradeRow.querySelector<HTMLElement>("span")?.className).toContain("bg-(--well-fill)");
    const subtitle = [...tradeRow.querySelectorAll<HTMLElement>("span")].find(
      (node) => node.textContent === "Charts, order book and quick trade",
    );
    expect(subtitle?.className).toContain("text-secondary-foreground");

    fireEvent.click(view.container.querySelector<HTMLElement>('[data-page="/portfolio"]')!);
    expect(locationOf(view)).toBe("/portfolio");

    fireEvent.click(view.container.querySelector<HTMLElement>('[data-page="/settings"]')!);
    expect(locationOf(view)).toBe("/settings");
  });

  test("the Wallet page warms and opens the connect flow", () => {
    const view = renderDom(<Harness />);

    const wallet = view.container.querySelector<HTMLElement>('[data-page="wallet"]')!;
    fireEvent.pointerDown(wallet);
    expect(warmCalls).toBe(1);
    fireEvent.click(wallet);

    expect(walletEntries).toEqual([CONNECT_WALLET_KEYS.nav]);
    expect(useAppStore.getState().isConnectWalletOpen(CONNECT_WALLET_KEYS.nav)).toBe(true);
    expect(locationOf(view)).toBe("/search");
  });

  test("bounds the markets list, reveals more rows, filters the full set and resets the window", async () => {
    marketList = manyMarkets;
    const view = renderDom(<Harness />);

    expect(rowCoins(view)).toHaveLength(MARKET_ROW_WINDOW_SIZE);
    expect(rowCoins(view)[0]).toBe("COIN074");
    expect(rowCoins(view)).not.toContain("COIN050");
    expect(view.container.querySelectorAll("[data-picker-row]")).toHaveLength(
      MARKET_ROW_WINDOW_SIZE,
    );
    expect(view.container.querySelector("[data-row-sentinel]")).not.toBeNull();
    expect(showMoreButton(view)).not.toBeNull();

    fireEvent.click(showMoreButton(view)!);
    expect(rowCoins(view)).toHaveLength(MARKET_ROW_WINDOW_SIZE * 2);
    expect(rowCoins(view)).toContain("COIN050");

    const input = view.getByRole("searchbox", {
      name: "Search markets and pages",
    }) as HTMLInputElement;
    await setInputValue(input, "coin0");
    await waitFor(() => {
      expect(rowCoins(view)).toHaveLength(MARKET_ROW_WINDOW_SIZE);
    });
    expect(showMoreButton(view)).not.toBeNull();

    await setInputValue(input, "coin005");
    await waitFor(() => {
      expect(rowCoins(view)).toEqual(["COIN005"]);
    });
    expect(showMoreButton(view)).toBeNull();

    fireEvent.click(view.getByRole("button", { name: "Clear search" }));
    await waitFor(() => {
      expect(rowCoins(view)).toHaveLength(MARKET_ROW_WINDOW_SIZE);
    });
    while (showMoreButton(view) !== null) fireEvent.click(showMoreButton(view)!);
    expect(rowCoins(view)).toHaveLength(MANY_MARKET_COUNT);
    expect(rowCoins(view)).toContain("COIN000");
  });

  test("toggling a star keeps row identity stable and updates only that row", () => {
    marketList = manyMarkets;
    const view = renderDom(<Harness />);
    const [firstCoin, secondCoin] = rowCoins(view);

    const firstRow = view.container.querySelector<HTMLElement>(`[data-market-row="${firstCoin}"]`)!;
    const secondRow = view.container.querySelector<HTMLElement>(
      `[data-market-row="${secondCoin}"]`,
    )!;
    const secondStar = view.container.querySelector<HTMLElement>(
      `[data-picker-star="perp:${secondCoin}"]`,
    )!;
    const firstStar = view.container.querySelector<HTMLElement>(
      `[data-picker-star="perp:${firstCoin}"]`,
    )!;
    expect(firstStar.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(firstStar);

    expect(
      view.container
        .querySelector<HTMLElement>(`[data-picker-star="perp:${firstCoin}"]`)
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(view.container.querySelector(`[data-market-row="${firstCoin}"]`)).toBe(firstRow);
    expect(view.container.querySelector(`[data-market-row="${secondCoin}"]`)).toBe(secondRow);
    expect(view.container.querySelector(`[data-picker-star="perp:${secondCoin}"]`)).toBe(
      secondStar,
    );
    expect(secondStar.getAttribute("aria-pressed")).toBe("false");
    expect(rowCoins(view)).toHaveLength(MARKET_ROW_WINDOW_SIZE);
    expect(showMoreButton(view)).not.toBeNull();
  });

  test("the market picker windows rows, searches the full dataset and resets on clear", async () => {
    marketList = manyMarkets;
    const view = renderDom(
      <MobileMarketPickerPage currentSymbol="COIN000" onBack={noop} onSelect={noop} />,
    );

    expect(rowCoins(view)).toHaveLength(MARKET_ROW_WINDOW_SIZE);
    expect(rowCoins(view)[0]).toBe("COIN000");
    expect(
      view.container.querySelector<HTMLElement>('[data-market-row="COIN000"]')?.dataset.active,
    ).toBe("true");

    fireEvent.click(showMoreButton(view)!);
    expect(rowCoins(view)).toHaveLength(MARKET_ROW_WINDOW_SIZE * 2);
    expect(rowCoins(view)).toContain("COIN024");

    const search = view.getByRole("searchbox", { name: /search markets/i }) as HTMLInputElement;
    await setInputValue(search, "coin065");
    await waitFor(() => {
      expect(rowCoins(view)).toEqual(["COIN065"]);
    });
    expect(showMoreButton(view)).toBeNull();

    fireEvent.click(view.getByRole("button", { name: "Clear search" }));
    await waitFor(() => {
      expect(rowCoins(view)).toHaveLength(MARKET_ROW_WINDOW_SIZE);
    });
    expect(rowCoins(view)[0]).toBe("COIN000");
  });

  test("the keyboard inset lifts the floating bar above the keyboard", async () => {
    const view = renderDom(<Harness />);
    const bar = view.container.querySelector<HTMLElement>('[data-slot="mobile-search-bar"]')!;

    expect(bar.style.bottom).toBe("");
    await setViewportHeight(400);
    expect(bar.style.bottom).toBe("400px");
    await setViewportHeight(800);
    expect(bar.style.bottom).toBe("");
  });
});
