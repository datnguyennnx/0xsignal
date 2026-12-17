/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { act, within } from "@testing-library/react";
import { useEffect } from "react";

import { DEFAULT_SIG_FIGS } from "@/core/utils/formatters";
import type { DisplayOrderbookLevel, OrderbookData } from "@/core/utils/hyperliquid";
import type { TradeTick } from "@/features/trade/lib/trade-tick";
import { useMarketDataStore } from "@/stores/use-market-data-store";
import { useTradeUIStore } from "@/stores/use-trade-ui-store";

import { OrderbookWidget } from "@/features/trade/components/orderbook-widget";
import * as orderbookHookModule from "@/features/trade/hooks/use-hyperliquid-orderbook";
import * as wsModule from "@/features/trade/hooks/use-hyperliquid-ws";

import { useOrderbookWidget } from "@/features/trade/hooks/use-orderbook-widget";
import { MobileBookRow, MobileOrderbook } from "@/features/trade/mobile/mobile-orderbook";
import { MobileOrderbookDetail } from "@/features/trade/mobile/mobile-orderbook-detail";
import { MobileOrderbookRowSheet } from "@/features/trade/mobile/mobile-orderbook-row-sheet";

import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../../test/render";

const SYMBOL = "BTC";
const noop = (): void => {};

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  });
}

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

beforeEach(() => {
  scenario = { orderbook: readyBook(), error: null };
  modelInstances = [];
  wsSubscriptions = [];
  retrySpy.mockClear();
  useTradeUIStore.setState({ nSigFigs: DEFAULT_SIG_FIGS, orderbookView: "book" });
  useMarketDataStore.setState({
    allMids: { [SYMBOL]: 99.5 },
    assetCtx: {
      [SYMBOL]: {
        markPx: 99.25,
        prevDayPx: 98,
        funding: 0,
        dayNtlVlm: 1,
        openInterest: 1,
        oraclePx: 99.25,
      },
    },
    trades: { [SYMBOL]: tradeTape() },
  });
  installStubs();
});

afterEach(() => {
  cleanup();
  for (const scope of scopes.splice(0)) scope.restore();
  document.querySelector("#overlay-root")?.replaceChildren();
});

const selectedTab = (view: ReturnType<typeof renderDom>, name: string): string | null =>
  view.getByRole("tab", { name }).getAttribute("aria-selected");

const rowCells = (row: Element | null): Element[] =>
  Array.from(row?.querySelectorAll("span") ?? []).filter(
    (cell) => !cell.hasAttribute("aria-hidden"),
  );

const leafTextCells = (root: Element): Element[] =>
  Array.from(root.querySelectorAll("span")).filter(
    (cell) => cell.children.length === 0 && !cell.hasAttribute("aria-hidden"),
  );

describe("flat root order book", () => {
  test("renders ten asks and ten bids in a content-sized panel without tabs, coin selector, or a mid/spread strip", () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]");

    expect(panel).not.toBeNull();
    expect(panel!.dataset.layout).toBe("full");
    expect(panel!.dataset.variant).toBe("flat");
    expect(panel!.querySelectorAll('[data-book-side="ask"] [data-orderbook-row]')).toHaveLength(10);
    expect(panel!.querySelectorAll('[data-book-side="bid"] [data-orderbook-row]')).toHaveLength(10);
    // The panel is content-sized in flow: no height that a shorter parent could clamp it to.
    expect(panel!.classList.contains("h-fit")).toBe(false);
    expect(panel!.classList.contains("h-full")).toBe(false);
    expect(panel!.classList.contains("min-h-full")).toBe(false);
    expect(panel!.className).toContain("grow");
    expect(panel!.className).toContain("overflow-hidden");
    // The furthest ask and the last bid are both in the window, so neither end is a cut row.
    expect(panel!.querySelector('[data-book-side="ask"] [data-price="111"]')).not.toBeNull();
    expect(panel!.querySelector('[data-book-side="bid"] [data-price="89"]')).not.toBeNull();
    expect(view.queryAllByRole("tab")).toHaveLength(0);
    expect(panel!.querySelector('[role="tablist"]')).toBeNull();
    expect(view.queryByRole("combobox", { name: "Coin" })).toBeNull();
    expect(panel!.querySelector('[data-role="card"]')).toBeNull();
    expect(panel!.className).not.toContain("backdrop-blur");
    expect(panel!.querySelector("[data-orderbook-mid]")).toBeNull();
    expect(panel!.textContent).not.toMatch(/Mid|Spread/);
    expect(panel!.querySelector("select")).toBeNull();
  });

  test("shows only the last price, centred over the book, with no mark line", () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} lastPriceTone="neutral" />);
    const block = view.container.querySelector<HTMLElement>("[data-orderbook-price]");

    expect(block).not.toBeNull();
    expect(block!.textContent).not.toMatch(/Mid|Spread/);
    expect(block!.querySelector(".uppercase")).toBeNull();
    expect(block!.className).toContain("items-center");
    expect(block!.className).toContain("text-center");

    const srLabels = Array.from(block!.querySelectorAll(".sr-only"), (node) => node.textContent);
    expect(srLabels).toEqual(["Last price"]);

    const last = block!.querySelector<HTMLElement>("[data-orderbook-last]");
    expect(last?.textContent).toBe("99.500");
    expect(last!.className).toContain("text-[length:var(--text-title)]");
    expect(last!.className).not.toContain("title-lg");
    expect(last!.className).toContain("font-semibold");
    expect(last!.className).toContain("tabular-nums");
    expect(last!.className).toContain("text-foreground");
    expect(last!.className).not.toContain("text-primary");
    expect(block!.className).toContain("py-0.5");
    expect(block!.className).not.toContain("py-px");
    expect(block!.querySelector("[data-orderbook-mark]")).toBeNull();
    expect(block!.children).toHaveLength(1);
  });

  test("prints the two-column header and depth bars", () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]")!;
    const header = panel.querySelector("[data-orderbook-header]");

    expect(header?.textContent).toContain("Price");
    expect(header?.textContent).toContain("Size");
    expect(header?.textContent).not.toContain("Total");

    const bidRow = panel.querySelector<HTMLElement>('[data-orderbook-row][data-price="98"]');
    const askRow = panel.querySelector<HTMLElement>('[data-orderbook-row][data-price="102"]');

    expect(bidRow).not.toBeNull();
    expect(askRow).not.toBeNull();
    expect(bidRow!.dataset.side).toBe("bid");
    expect(askRow!.dataset.side).toBe("ask");
    expect(bidRow!.className).toContain("tabular-nums");
    expect(bidRow!.className).toContain("type-data");
    expect(bidRow!.querySelector(".font-medium")?.className).toContain("book-up-ink");
    expect(askRow!.querySelector(".font-medium")?.className).toContain("book-down-ink");
    expect(bidRow!.querySelector('[style*="scaleX"]')).not.toBeNull();
    expect(bidRow!.querySelector(".bg-trade-up")).not.toBeNull();
    expect(bidRow!.querySelector(".bg-trade-down")).toBeNull();
    expect(askRow!.querySelector(".bg-trade-down")).not.toBeNull();
    expect(askRow!.querySelector(".bg-trade-up")).toBeNull();

    const bidCells = rowCells(bidRow);
    const askCells = rowCells(askRow);
    expect(bidCells).toHaveLength(2);
    expect(askCells).toHaveLength(2);
    expect(bidCells[1]?.className).toContain("text-foreground");
    expect(bidCells[1]?.className).not.toContain("text-primary");
    expect(askCells[1]?.className).toContain("text-foreground");
    expect(askCells[1]?.className).not.toContain("text-primary");
    expect(view.queryByRole("combobox", { name: "Aggregation" })).toBeNull();
    expect(panel.querySelector("select")).toBeNull();
  });

  test("renders total cells in foreground ink without a stale primary accent", () => {
    const view = renderDom(
      <MobileBookRow
        price={98}
        size={2}
        total={5}
        side="bid"
        index={0}
        depthPercent={50}
        nSigFigs={5}
        showTotal
      />,
    );
    const row = view.container.querySelector<HTMLElement>("[data-orderbook-row]")!;
    const cells = rowCells(row);

    expect(cells).toHaveLength(3);
    expect(cells[0]?.className).toContain("book-up-ink");
    for (const cell of cells.slice(1)) {
      expect(cell.className).toContain("text-foreground");
      expect(cell.className).not.toContain("text-primary");
    }
    expect(row.querySelector(".bg-trade-up")).not.toBeNull();
  });

  test("keeps the shared default aggregation while the footer exposes price precision", () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const ask = view.container.querySelector<HTMLElement>('[data-orderbook-row][data-price="102"]');
    const trigger = view.getByRole("button", { name: "Price precision: 0.01" });

    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(view.container.querySelector("select")).toBeNull();
    expect(useTradeUIStore.getState().nSigFigs).toBe(DEFAULT_SIG_FIGS);
    expect(ask?.textContent).toContain("102.00");
  });

  test("opens the precision card sheet and applies the chosen value", async () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const trigger = view.getByRole("button", { name: "Price precision: 0.01" });

    trigger.focus();
    fireEvent.click(trigger);

    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const sheet = view.getByRole("dialog", { name: "Price precision" });
    expect(sheet.dataset.presentation).toBe("sheet");
    expect(view.queryByRole("menu")).toBeNull();
    expect(document.querySelector("[data-overlay-backdrop]")).not.toBeNull();

    const group = within(sheet).getByRole("radiogroup", { name: "Price precision" });
    expect(
      within(group)
        .getAllByRole("radio")
        .map((item) => item.closest("label")?.textContent),
    ).toEqual(["0.01", "0.1", "1", "10", "Raw"]);
    const checked = group.querySelectorAll<HTMLInputElement>('input[type="radio"]:checked');
    expect(checked).toHaveLength(1);
    expect(checked[0]?.closest("label")?.textContent).toBe("0.01");
    const checkedCard = checked[0]?.closest<HTMLElement>('[data-slot="choice-card"]');
    expect(checkedCard?.className).toContain("border-(--choice-card-border-selected)");
    expect(checkedCard?.className).toContain("bg-(--choice-card-fill-selected)");
    expect(group.querySelector('[data-slot="choice-card-check"]')).toBeNull();

    fireEvent.click(within(group).getByRole("radio", { name: "0.1" }));
    await settle();

    expect(useTradeUIStore.getState().nSigFigs).toBe(4);
    expect(view.queryByRole("dialog") === null).toBe(true);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.textContent).toContain("0.1");
  });

  test("dismisses the precision card sheet on Escape and backdrop press without changing the value", async () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const trigger = view.getByRole("button", { name: "Price precision: 0.01" });

    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.keyDown(view.getByRole("dialog", { name: "Price precision" }), { key: "Escape" });
    await settle();

    expect(view.queryByRole("dialog") === null).toBe(true);
    expect(document.activeElement).toBe(trigger);
    expect(useTradeUIStore.getState().nSigFigs).toBe(DEFAULT_SIG_FIGS);

    fireEvent.click(trigger);
    expect(view.getByRole("dialog", { name: "Price precision" })).not.toBeNull();

    fireEvent.click(
      document.querySelector<HTMLElement>("[data-overlay-backdrop]") ?? document.body,
    );
    await settle();

    expect(view.queryByRole("dialog") === null).toBe(true);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  test("opens the detail from the footer book-view control", () => {
    const openDetail = mock(() => undefined);
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} onOpenDetail={openDetail} />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]")!;

    fireEvent.click(panel.querySelector("[data-orderbook-open-view]")!);
    expect(openDetail).toHaveBeenCalledTimes(1);
    expect(panel.querySelector("select")).toBeNull();
    expect(view.queryByRole("dialog")).toBeNull();
  });

  test("owns one orderbook model and no trades stream at the root", () => {
    renderDom(<MobileOrderbook symbol={SYMBOL} />);

    expect(modelInstances).toEqual([SYMBOL]);
    expect(wsSubscriptions.filter((entry) => entry.channel === "trades")).toHaveLength(0);
  });

  test("tones the last price from the top trade tick and mid direction without touching rows", () => {
    useMarketDataStore.setState({ trades: { [SYMBOL]: [] }, allMids: { [SYMBOL]: 99.5 } });
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const last = (): HTMLElement =>
      view.container.querySelector<HTMLElement>("[data-orderbook-last]")!;

    expect(last().className).toContain("text-foreground");
    expect(last().className).not.toContain("text-primary");
    const row = view.container.querySelector<HTMLElement>('[data-orderbook-row][data-price="98"]')!;
    const records: MutationRecord[] = [];
    const observer = new MutationObserver((list) => {
      records.push(...list);
    });
    observer.observe(row, {
      attributes: true,
      childList: true,
      subtree: true,
      characterData: true,
    });

    act(() => {
      useMarketDataStore.setState({ allMids: { [SYMBOL]: 100 } });
    });
    expect(last().className).toContain("text-trade-up");
    act(() => {
      useMarketDataStore.setState({ allMids: { [SYMBOL]: 99 } });
    });
    expect(last().className).toContain("text-trade-down");
    act(() => {
      useMarketDataStore.setState({
        trades: {
          [SYMBOL]: [{ px: 123, sz: 1, time: TRADE_TIME, side: "buy", hash: null, tid: 9 }],
        },
      });
    });
    expect(last().className).toContain("text-trade-up");
    observer.disconnect();
    expect(records).toHaveLength(0);
  });

  test("keeps the widget model and memoized rows stable across rerenders", () => {
    const seen: ReturnType<typeof useOrderbookWidget>[] = [];
    function Probe() {
      seen.push(useOrderbookWidget(SYMBOL));
      return null;
    }

    const view = renderDom(<Probe />);
    view.rerender(<Probe />);

    expect(seen).toHaveLength(2);
    expect(seen[0]).toBe(seen[1]!);
    expect((MobileBookRow as unknown as { $$typeof?: symbol }).$$typeof).toBe(
      Symbol.for("react.memo"),
    );
  });
});

describe("pushed order book detail", () => {
  test("renders one Book/Trades tablist with twenty paired levels per side and no last/mark block", () => {
    const view = renderDom(<MobileOrderbookDetail symbol={SYMBOL} />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]");

    const tabs = view.getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Book", "Trades"]);
    expect(view.container.querySelectorAll('[role="tablist"]')).toHaveLength(1);
    expect(selectedTab(view, "Book")).toBe("true");
    expect(panel).not.toBeNull();
    expect(panel!.dataset.layout).toBe("detail");
    expect(panel!.querySelectorAll('[data-book-side="ask"][data-orderbook-row]')).toHaveLength(20);
    expect(panel!.querySelectorAll('[data-book-side="bid"][data-orderbook-row]')).toHaveLength(20);
    expect(panel!.querySelectorAll("[data-orderbook-pair]")).toHaveLength(20);
    expect(panel!.querySelector("[data-orderbook-ratio]")).not.toBeNull();
    expect(view.queryByRole("combobox")).toBeNull();
    expect(panel!.querySelector("select")).toBeNull();
    expect(panel!.querySelector("[data-orderbook-footer]")).toBeNull();
    expect(panel!.querySelector("h2")?.textContent).toContain("order book");
    expect(panel!.querySelector("[data-orderbook-mid]")).toBeNull();
    expect(panel!.textContent).not.toMatch(/Mid|Spread/);
    expect(panel!.querySelector("[data-orderbook-price]")).toBeNull();
    expect(panel!.querySelector("[data-orderbook-last]")).toBeNull();
    expect(panel!.querySelector("[data-orderbook-mark]")).toBeNull();

    const header = panel!.querySelector<HTMLElement>("[data-orderbook-header]");
    expect(Array.from(header!.children, (cell) => cell.textContent?.trim())).toEqual([
      "Bids",
      "Asks",
    ]);

    const row = panel!.querySelector<HTMLElement>('[data-orderbook-row][data-price="98"]');
    expect(row).not.toBeNull();
    expect(row!.querySelector('[style*="scaleX"]')).not.toBeNull();
    expect(rowCells(row)).toHaveLength(2);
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

  test("caps the trades tab at the newest fifty rows", () => {
    const tape: TradeTick[] = Array.from({ length: 60 }, (_, index) => {
      const newestRank = 60 - index;
      return {
        px: 100 + newestRank,
        sz: newestRank,
        time: TRADE_TIME - index * 1000,
        side: "buy",
        hash: null,
        tid: newestRank,
      };
    });
    useMarketDataStore.setState({ trades: { [SYMBOL]: tape } });

    const view = renderDom(<MobileOrderbookDetail symbol={SYMBOL} />);
    fireEvent.click(view.getByRole("tab", { name: "Trades" }));

    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]")!;
    const rows = Array.from(panel.querySelectorAll("[data-trade-row]"));

    expect(rows).toHaveLength(50);
    expect(rows[0]?.textContent).toContain("160.00");
    expect(rows[49]?.textContent).toContain("111.00");
    expect(panel.textContent).not.toContain("110.00");
    expect(panel.textContent).not.toContain("101.00");
  });
});

describe("symmetric chart order book", () => {
  test("pairs bid and ask levels with a buy/sell ratio", () => {
    const view = renderDom(<MobileOrderbookDetail symbol={SYMBOL} layout="symmetric" />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]");

    expect(panel).not.toBeNull();
    expect(panel!.dataset.layout).toBe("symmetric");
    expect(panel!.textContent).not.toMatch(/order book/i);
    expect(panel!.querySelector("[data-orderbook-mid]")).toBeNull();
    expect(panel!.querySelector("[data-orderbook-price]")).toBeNull();
    expect(panel!.querySelector("[data-orderbook-last]")).toBeNull();
    expect(panel!.querySelector("[data-orderbook-mark]")).toBeNull();
    expect(panel!.querySelector("[data-orderbook-ratio]")).not.toBeNull();

    const header = panel!.querySelector<HTMLElement>("[data-orderbook-header]");
    expect(header).not.toBeNull();
    expect(header!.textContent).not.toMatch(/Size|Price/);
    expect(header!.children).toHaveLength(2);
    expect(Array.from(header!.children, (cell) => cell.textContent?.trim())).toEqual([
      "Bids",
      "Asks",
    ]);

    const pair = Array.from(panel!.querySelectorAll("[data-orderbook-pair]")).find((row) =>
      (row.textContent ?? "").includes("98"),
    );
    expect(pair).toBeDefined();

    const bid = pair!.querySelector<HTMLElement>('[data-book-side="bid"]');
    const ask = pair!.querySelector<HTMLElement>('[data-book-side="ask"]');
    expect(bid).not.toBeNull();
    expect(ask).not.toBeNull();

    const bidCells = leafTextCells(bid!);
    const askCells = leafTextCells(ask!);
    expect(bidCells).toHaveLength(2);
    expect(askCells).toHaveLength(2);
    expect(bidCells[0]?.textContent?.trim()).toBe("1.00");
    expect(bidCells[1]?.textContent).toContain("98");
    expect(askCells[0]?.textContent).toContain("102");
    expect(askCells[1]?.textContent?.trim()).toBe("1.50");
    expect(bidCells[0]?.className).toContain("text-foreground");
    expect(bidCells[0]?.className).not.toContain("text-primary");
    expect(bidCells[1]?.className).toContain("book-up-ink");
    expect(askCells[0]?.className).toContain("book-down-ink");
    expect(askCells[1]?.className).toContain("text-foreground");
    expect(askCells[1]?.className).not.toContain("text-primary");
    expect(bid!.querySelector(".bg-trade-up")).not.toBeNull();
    expect(ask!.querySelector(".bg-trade-down")).not.toBeNull();
  });

  test("labels the visible-volume ratio as Buy and Sell percentages", () => {
    scenario = {
      orderbook: {
        bids: [level(98, 1, 1)],
        asks: [level(102, 9, 9)],
        spread: 4,
        spreadPercent: (4 / 98) * 100,
        midPrice: 100,
      },
      error: null,
    };
    const view = renderDom(<MobileOrderbookDetail symbol={SYMBOL} layout="symmetric" />);
    const ratio = view.container.querySelector<HTMLElement>("[data-orderbook-ratio]");

    expect(ratio).not.toBeNull();
    const ratioText = (ratio!.textContent ?? "").replaceAll(/\s+/g, " ").trim();
    expect(ratioText).toContain("Buy 10%");
    expect(ratioText).toContain("90% Sell");

    const fills = Array.from(ratio!.querySelectorAll<HTMLElement>("span"));
    expect(fills.some((span) => span.className.includes("bg-trade-up"))).toBe(true);
    expect(fills.some((span) => span.className.includes("bg-trade-down"))).toBe(true);

    const labels = leafTextCells(ratio!);
    expect(labels.find((cell) => cell.textContent?.includes("Buy"))?.className).toContain(
      "book-up-ink",
    );
    expect(labels.find((cell) => cell.textContent?.includes("Sell"))?.className).toContain(
      "book-down-ink",
    );
  });

  test("keeps the default book unchanged with no layout or an explicit default", () => {
    const implicit = renderDom(
      <MobileOrderbook symbol={SYMBOL} />,
    ).container.querySelector<HTMLElement>("[data-orderbook-panel]");
    expect(implicit).not.toBeNull();
    expect(implicit!.dataset.layout).toBe("full");
    expect(implicit!.querySelector("[data-orderbook-ratio]")).toBeNull();
    expect(implicit!.querySelectorAll('[data-book-side="ask"] [data-orderbook-row]')).toHaveLength(
      10,
    );
    expect(implicit!.querySelectorAll('[data-book-side="bid"] [data-orderbook-row]')).toHaveLength(
      10,
    );

    const explicit = renderDom(
      <MobileOrderbook symbol={SYMBOL} />,
    ).container.querySelector<HTMLElement>("[data-orderbook-panel]");
    expect(explicit).not.toBeNull();
    expect(explicit!.dataset.layout).not.toBe("symmetric");
    expect(explicit!.querySelector("[data-orderbook-ratio]")).toBeNull();
    expect(explicit!.querySelectorAll('[data-book-side="ask"] [data-orderbook-row]')).toHaveLength(
      10,
    );
    expect(explicit!.querySelectorAll('[data-book-side="bid"] [data-orderbook-row]')).toHaveLength(
      10,
    );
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

    const cells = rowCells(row);
    expect(cells).toHaveLength(3);
    expect(cells[0]?.className).toContain("book-up-ink");
    for (const cell of cells.slice(1)) {
      expect(cell.className).toContain("text-foreground");
      expect(cell.className).not.toContain("text-primary");
    }
    expect(row!.querySelector(".bg-trade-up")).not.toBeNull();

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
  test("routes loading through the flat placeholder with the book's full card shape", () => {
    scenario = { orderbook: undefined, error: null };
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);

    const output = view.getByLabelText("Loading order book");
    expect(output.tagName).toBe("OUTPUT");
    expect(output.getAttribute("aria-busy")).toBe("true");
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]");
    expect(panel?.dataset.variant).toBe("flat");
    expect(panel?.querySelector('[data-role="card"]')).toBeNull();
    expect(panel!.className).toContain("gap-0.5");
    expect(panel!.querySelector('[data-role="well"]')).toBeNull();

    const header = panel!.querySelector<HTMLElement>("[data-orderbook-header]");
    expect(header).not.toBeNull();
    expect(header!.className).toContain("h-[1.125rem]");
    expect(header!.className).toContain("px-2");
    expect(header!.children).toHaveLength(3);

    for (const side of ["ask", "bid"] as const) {
      const block = panel!.querySelector<HTMLElement>(`[data-book-side="${side}"]`);
      expect(block).not.toBeNull();
      expect(block!.children).toHaveLength(10);
      const row = block!.firstElementChild as HTMLElement;
      expect(row.className).toContain("h-[1.125rem]");
      expect(row.className).toContain("gap-1");
      expect(row.className).toContain("px-2");
      expect(row.children).toHaveLength(3);
      expect(row.children[2]!.className).toContain("size-icon-sm");
    }

    const price = panel!.querySelector<HTMLElement>("[data-orderbook-price]");
    expect(price).not.toBeNull();
    expect(price!.className).toContain("py-0.5");
    expect(price!.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(1);

    const footer = panel!.querySelector<HTMLElement>("[data-orderbook-footer]");
    expect(footer).not.toBeNull();
    expect(footer!.className).toContain("h-8");
    expect(footer!.children).toHaveLength(2);
  });

  test("routes detail loading through the symmetric ratio, column and paired-row placeholder", () => {
    scenario = { orderbook: undefined, error: null };
    const view = renderDom(<MobileOrderbookDetail symbol={SYMBOL} layout="symmetric" />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]")!;
    const output = view.getByLabelText("Loading order book");

    expect(output.tagName).toBe("OUTPUT");
    expect(output.className).not.toContain("p-2");
    expect(output.className).not.toContain("gap-1");
    expect(panel.querySelector('[data-role="well"]')).toBeNull();

    const ratio = panel.querySelector<HTMLElement>("[data-orderbook-ratio]");
    expect(ratio).not.toBeNull();
    expect(ratio!.className).toContain("px-2");
    expect(ratio!.className).toContain("py-1");
    expect(ratio!.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(3);

    const header = panel.querySelector<HTMLElement>("[data-orderbook-header]");
    expect(header?.className).toContain("sr-only");
    expect(Array.from(header!.children, (cell) => cell.textContent?.trim())).toEqual([
      "Bids",
      "Asks",
    ]);

    const columns = panel.querySelector<HTMLElement>("[data-orderbook-columns]");
    expect(columns).not.toBeNull();
    expect(columns!.className).toContain(
      "grid-cols-[minmax(0,1fr)_minmax(0,1fr)_1px_minmax(0,1fr)_minmax(0,1fr)]",
    );
    expect(columns!.className).toContain("h-7");
    expect(columns!.className).toContain("gap-x-(--gap-inline)");
    expect(columns!.className).toContain("px-(--gap-inline)");
    expect(columns!.children).toHaveLength(5);

    const pairs = panel.querySelectorAll<HTMLElement>("[data-orderbook-pair]");
    expect(pairs).toHaveLength(20);
    const first = pairs[0]!;
    expect(first.className).toContain(
      "grid-cols-[minmax(0,1fr)_minmax(0,1fr)_1px_minmax(0,1fr)_minmax(0,1fr)]",
    );
    expect(first.className).toContain("gap-x-0!");
    expect(first.className).not.toContain("gap-1");
    expect(first.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(4);
    expect(first.querySelector(".bg-border\\/25")).not.toBeNull();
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
