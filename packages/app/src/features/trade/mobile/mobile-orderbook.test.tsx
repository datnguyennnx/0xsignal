/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { useEffect } from "react";

import { DEFAULT_SIG_FIGS } from "@/core/utils/formatters";
import type { DisplayOrderbookLevel, OrderbookData } from "@/core/utils/hyperliquid";
import type { TradeTick } from "@/features/trade/lib/trade-tick";
import { useMarketDataStore } from "@/stores/use-market-data-store";
import { useTradeUIStore } from "@/stores/use-trade-ui-store";

import { OrderbookWidget } from "@/features/trade/components/orderbook-widget";
import * as orderbookHookModule from "@/features/trade/hooks/use-hyperliquid-orderbook";
import * as wsModule from "@/features/trade/hooks/use-hyperliquid-ws";

import { MobileOrderbook } from "@/features/trade/mobile/mobile-orderbook";
import { MobileOrderbookDetail } from "@/features/trade/mobile/mobile-orderbook-detail";
import { MobileOrderbookRowSheet } from "@/features/trade/mobile/mobile-orderbook-row-sheet";

import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../../test/render";

const SYMBOL = "BTC";
const noop = (): void => {};

const level = (price: number, size: number, total: number): DisplayOrderbookLevel => ({
  price,
  size,
  total,
});

const readyBook = (): OrderbookData => {
  const bids: DisplayOrderbookLevel[] = Array.from({ length: 24 }, (_, index) =>
    level(98 - index, 1 + index * 0.25, 3 + index),
  );
  bids[2] = level(0, 1, 1);
  const asks = Array.from({ length: 24 }, (_, index) =>
    level(102 + index, 1.5 + index * 0.1, 7 + index),
  );
  return {
    bids,
    asks,
    spread: 4,
    spreadPercent: (4 / 98) * 100,
    midPrice: 100,
  };
};

const emptyBook = (): OrderbookData => ({
  bids: [],
  asks: [],
  spread: 0,
  spreadPercent: 0,
  midPrice: 0,
});

const TRADE_TIME = Date.UTC(2026, 0, 2, 13, 45, 7);

const tradeTape = (): TradeTick[] => [
  { px: 123.45, sz: 0.5, time: TRADE_TIME, side: "buy", hash: "0xfeed", tid: 1 },
  { px: 120, sz: 2, time: TRADE_TIME - 1000, side: "sell", hash: null, tid: 2 },
];

interface BookScenario {
  orderbook: OrderbookData | undefined;
  error: string | null;
}

interface SubscriptionLike {
  channel: string;
  symbol?: string;
}

let scenario: BookScenario = { orderbook: undefined, error: null };
let modelInstances: string[] = [];
let wsSubscriptions: SubscriptionLike[] = [];
let scopes: ModuleStubScope[] = [];
const retrySpy = mock(() => undefined);

function useStubOrderbook(symbol: string, _enabled = true, _options?: unknown) {
  useEffect(() => {
    modelInstances.push(symbol);
    return () => {
      const index = modelInstances.lastIndexOf(symbol);
      if (index !== -1) modelInstances.splice(index, 1);
    };
  }, [symbol]);

  return { orderbook: scenario.orderbook, error: scenario.error, retry: retrySpy };
}

function useStubWs({
  subscription,
  enabled = true,
}: {
  subscription: SubscriptionLike | null;
  enabled?: boolean;
}) {
  useEffect(() => {
    if (!enabled || subscription === null) return () => {};
    wsSubscriptions.push(subscription);
    return () => {};
  }, [enabled, subscription]);

  return { isConnected: false, subscription };
}

const installStubs = (): void => {
  scopes = [
    stubModule(orderbookHookModule, () => ({ useHyperliquidOrderbook: useStubOrderbook })),
    stubModule(wsModule, () => ({ useHyperliquidWs: useStubWs })),
  ];
};

const innerWidthDescriptor = Object.getOwnPropertyDescriptor(window, "innerWidth");

beforeEach(() => {
  scenario = { orderbook: readyBook(), error: null };
  modelInstances = [];
  wsSubscriptions = [];
  retrySpy.mockClear();
  useTradeUIStore.setState({ nSigFigs: DEFAULT_SIG_FIGS, orderbookView: "book" });
  useMarketDataStore.setState({ trades: { [SYMBOL]: tradeTape() } });
  installStubs();
});

afterEach(() => {
  cleanup();
  for (const scope of scopes.splice(0)) scope.restore();
  document.querySelector("#overlay-root")?.replaceChildren();
  if (innerWidthDescriptor !== undefined) {
    Object.defineProperty(window, "innerWidth", innerWidthDescriptor);
  }
});

const selectedTab = (view: ReturnType<typeof renderDom>, name: string): string | null =>
  view.getByRole("tab", { name }).getAttribute("aria-selected");

const rowCells = (row: Element | null): Element[] =>
  Array.from(row?.querySelectorAll("span") ?? []).filter(
    (cell) => !cell.hasAttribute("aria-hidden"),
  );

describe("flat root order book", () => {
  test("renders six asks and six bids without tabs, coin or precision controls, or card chrome", () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]");

    expect(panel).not.toBeNull();
    expect(panel!.dataset.layout).toBe("full");
    expect(panel!.dataset.variant).toBe("flat");
    expect(panel!.querySelectorAll('[data-book-side="ask"] [data-orderbook-row]')).toHaveLength(6);
    expect(panel!.querySelectorAll('[data-book-side="bid"] [data-orderbook-row]')).toHaveLength(6);
    expect(view.queryAllByRole("tab")).toHaveLength(0);
    expect(panel!.querySelector('[role="tablist"]')).toBeNull();
    expect(view.queryByRole("combobox", { name: "Coin" })).toBeNull();
    expect(panel!.querySelector('[data-role="card"]')).toBeNull();
    expect(panel!.className).toContain("w-full");
    expect(panel!.className).toContain("min-w-0");
    expect(panel!.className).toContain("overflow-hidden");
    expect(panel!.className).not.toContain("backdrop-blur");
    expect(panel!.querySelector(".overflow-y-auto")).toBeNull();
    expect(panel!.querySelector("[data-orderbook-footer]")).toBeNull();
    expect(panel!.querySelector("select")).toBeNull();
  });

  test("prints the two-column header, colored mid and depth bars without a precision control", () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]")!;
    const header = panel.querySelector("[data-orderbook-header]");

    expect(header?.textContent).toContain("Price");
    expect(header?.textContent).toContain("Size");
    expect(header?.textContent).not.toContain("Total");

    const mid = panel.querySelector<HTMLElement>("[data-orderbook-mid]");
    expect(mid?.textContent).toContain("100.00");
    expect(mid?.textContent).toContain("+4.08%");
    expect(mid?.querySelector(".font-semibold")?.className).toContain("text-primary");

    const bidRow = panel.querySelector<HTMLElement>('[data-orderbook-row][data-price="98"]');
    const askRow = panel.querySelector<HTMLElement>('[data-orderbook-row][data-price="102"]');

    expect(bidRow).not.toBeNull();
    expect(askRow).not.toBeNull();
    expect(bidRow!.dataset.side).toBe("bid");
    expect(askRow!.dataset.side).toBe("ask");
    expect(bidRow!.style.height).toBe("1.25rem");
    expect(bidRow!.className).toContain("hit-area");
    expect(bidRow!.className).toContain("tabular-nums");
    expect(bidRow!.className).toContain("--text-data");
    expect(bidRow!.querySelector(".font-medium")?.className).toContain("book-up-ink");
    expect(askRow!.querySelector(".font-medium")?.className).toContain("book-down-ink");
    expect(bidRow!.querySelector('[style*="scaleX"]')).not.toBeNull();
    expect(view.queryByRole("combobox", { name: "Aggregation" })).toBeNull();
    expect(panel.querySelector("select")).toBeNull();
  });

  test("keeps the shared default aggregation with no mobile precision control", () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const ask = view.container.querySelector<HTMLElement>('[data-orderbook-row][data-price="102"]');

    expect(view.queryByRole("combobox")).toBeNull();
    expect(view.container.querySelector("select")).toBeNull();
    expect(useTradeUIStore.getState().nSigFigs).toBe(DEFAULT_SIG_FIGS);
    expect(ask?.textContent).toContain("102.00");
  });

  test("opens the detail from every book surface", () => {
    const openDetail = mock(() => undefined);
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} onOpenDetail={openDetail} />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]")!;

    fireEvent.click(panel.querySelector('[data-orderbook-row][data-price="98"]')!);
    expect(openDetail).toHaveBeenCalledTimes(1);

    fireEvent.click(panel.querySelector("[data-orderbook-mid]")!);
    expect(openDetail).toHaveBeenCalledTimes(2);

    fireEvent.click(panel.querySelector("[data-orderbook-header]")!);
    expect(openDetail).toHaveBeenCalledTimes(3);

    fireEvent.click(panel.querySelector("[data-orderbook-open]")!);
    expect(openDetail).toHaveBeenCalledTimes(4);
    expect(panel.querySelector("select")).toBeNull();
    expect(view.queryByRole("dialog")).toBeNull();
  });

  test("keeps the two root row cells flexible on a narrow width", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 320 });
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const row = view.container.querySelector('[data-orderbook-row][data-price="98"]');
    const cells = rowCells(row);

    expect(cells.length).toBeGreaterThanOrEqual(2);
    for (const cell of cells) {
      expect(cell.className).toContain("min-w-0");
      expect(cell.className).toContain("truncate");
      expect(cell.className).not.toMatch(/(^|\s)w-\[/);
    }
  });

  test("owns one orderbook model and no trades stream at the root", () => {
    renderDom(<MobileOrderbook symbol={SYMBOL} />);

    expect(modelInstances).toEqual([SYMBOL]);
    expect(wsSubscriptions.filter((entry) => entry.channel === "trades")).toHaveLength(0);
  });
});

describe("pushed order book detail", () => {
  test("renders one Book/Trades tablist with twenty levels per side and no precision control", () => {
    const view = renderDom(<MobileOrderbookDetail symbol={SYMBOL} />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]");

    expect(view.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Book", "Trades"]);
    expect(view.container.querySelectorAll('[role="tablist"]')).toHaveLength(1);
    expect(selectedTab(view, "Book")).toBe("true");
    expect(panel).not.toBeNull();
    expect(panel!.dataset.layout).toBe("detail");
    expect(panel!.querySelectorAll('[data-book-side="ask"] [data-orderbook-row]')).toHaveLength(20);
    expect(panel!.querySelectorAll('[data-book-side="bid"] [data-orderbook-row]')).toHaveLength(20);
    expect(panel!.querySelector("[data-detail-columns]")?.className).toContain(
      "@min-[30rem]:grid-cols-2",
    );
    expect(view.queryByRole("combobox")).toBeNull();
    expect(panel!.querySelector("select")).toBeNull();
    expect(panel!.querySelector("[data-orderbook-footer]")).toBeNull();
    expect(panel!.textContent).toContain("Spread");

    const row = panel!.querySelector<HTMLElement>('[data-orderbook-row][data-price="98"]');
    expect(row).not.toBeNull();
    expect(row!.style.height).toBe("1.25rem");
    expect(row!.className).toContain("hit-area");
    expect(row!.querySelector('[style*="scaleX"]')).not.toBeNull();
    expect(rowCells(row).length).toBeGreaterThanOrEqual(3);
    for (const cell of rowCells(row)) {
      expect(cell.className).toContain("min-w-0");
      expect(cell.className).toContain("truncate");
      expect(cell.className).not.toMatch(/(^|\s)w-\[/);
    }
  });

  test("opens the row sheet from a detail row and calls the host back affordance", () => {
    const onBack = mock(() => undefined);
    const view = renderDom(<MobileOrderbookDetail symbol={SYMBOL} onBack={onBack} />);

    fireEvent.click(view.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledTimes(1);

    fireEvent.click(view.container.querySelector('[data-orderbook-row][data-price="98"]')!);
    const sheet = view.getByRole("dialog");
    expect(sheet.textContent).toMatch(/98/);
  });

  test("switches to trades through the shared store with one model and one stream", () => {
    const view = renderDom(<MobileOrderbookDetail symbol={SYMBOL} />);
    expect(modelInstances).toEqual([SYMBOL]);

    fireEvent.click(view.getByRole("tab", { name: "Trades" }));
    expect(selectedTab(view, "Trades")).toBe("true");
    expect(useTradeUIStore.getState().orderbookView).toBe("trades");
    expect(view.getByRole("link", { name: /Open transaction/ })).not.toBeNull();
    expect(modelInstances).toEqual([SYMBOL]);
    expect(wsSubscriptions.filter((entry) => entry.channel === "trades")).toHaveLength(1);
  });
});

describe("touch row detail sheet", () => {
  test("renders the row sheet with price, size, total and depth", () => {
    const view = renderDom(
      <MobileOrderbookRowSheet
        open
        onOpenChange={noop}
        symbol={SYMBOL}
        row={{ side: "bid", price: 98, size: 2, total: 5, depthPercent: 50 }}
        nSigFigs={5}
      />,
    );

    const sheet = view.getByRole("dialog");
    expect(sheet.textContent).toContain("Price");
    expect(sheet.textContent).toContain("Size");
    expect(sheet.textContent).toContain("Total");
    expect(sheet.textContent).toMatch(/50(\.0)?%/);
    expect(sheet.textContent).toMatch(/98/);
  });
});

describe("desktop order book", () => {
  test("keeps the price precision select and hover popup after the mobile wrapper is added", () => {
    const view = renderDom(<OrderbookWidget symbol={SYMBOL} />);
    const row = view.container.querySelector<HTMLButtonElement>(
      '[data-orderbook-row][data-price="98"]',
    );
    expect(row).not.toBeNull();

    fireEvent.pointerOver(row!, { pointerType: "mouse" });
    const tooltip = view.getByRole("tooltip");
    expect(tooltip.getAttribute("aria-hidden")).not.toBe("true");
    expect(tooltip.textContent).toContain("Price");
    expect(tooltip.textContent).toContain("98");

    const precision = view.getByRole("combobox", { name: "Price precision" }) as HTMLSelectElement;
    expect(precision.value).toBe(String(DEFAULT_SIG_FIGS));

    fireEvent.change(precision, { target: { value: "3" } });
    expect(useTradeUIStore.getState().nSigFigs).toBe(3);
  });
});

describe("loading, empty and error states", () => {
  test("routes loading through the flat placeholder", () => {
    scenario = { orderbook: undefined, error: null };
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);

    view.getByLabelText("Loading order book");
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]");
    expect(panel?.dataset.variant).toBe("flat");
    expect(panel?.querySelector('[data-role="card"]')).toBeNull();
  });

  test("routes an empty book through the existing empty state", () => {
    scenario = { orderbook: emptyBook(), error: null };
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);

    view.getByText("No order book data");
    view.getByText("Waiting for the book to populate.");
  });

  test("routes errors through the existing widget and forwards retry", () => {
    scenario = { orderbook: undefined, error: "socket closed" };
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);

    const alert = view.getByRole("alert");
    expect(alert.textContent).toContain("Couldn't load order book");
    expect(alert.textContent).toContain("socket closed");

    fireEvent.click(view.getByRole("button", { name: "Retry" }));
    expect(retrySpy).toHaveBeenCalledTimes(1);
  });
});
