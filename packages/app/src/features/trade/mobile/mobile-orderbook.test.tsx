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
import {
  MobileOrderbookDetail,
  ZERO_GAP_CLASS,
} from "@/features/trade/mobile/mobile-orderbook-detail";
import { MobileOrderbookRowSheet } from "@/features/trade/mobile/mobile-orderbook-row-sheet";
import {
  BOOK_CELL_CLASS,
  BOOK_DIVIDER_CLASS,
  BOOK_EMPTY_HALF_CLASS,
  BOOK_GRID_CLASS,
  BOOK_ROW_HEIGHT_CLASS,
} from "@/features/trade/utils/orderbook-table-classes";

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

  test("sizes every level row and the column header at 18px from one constant", () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]")!;
    const header = panel.querySelector<HTMLElement>("[data-orderbook-header]")!;
    const rows = Array.from(panel.querySelectorAll<HTMLElement>("[data-orderbook-row]"));

    expect(header.className).toContain("h-[1.125rem]");
    expect(rows).toHaveLength(20);
    for (const row of rows) {
      expect(row.className).toContain("h-[1.125rem]");
      // One source for the height: the class, with no competing inline height on the row.
      expect(row.style.height).toBe("");
      expect(row.className).not.toMatch(/\bh-(4|5|6|7|8|9)\b/);
    }
  });

  test("runs the header, both blocks, the last price and the footer in normal flow", () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]")!;
    const children = Array.from(panel.children) as HTMLElement[];

    expect(children).toHaveLength(5);
    expect(children[0]!.dataset.orderbookHeader).toBe("true");
    expect(children[1]!.dataset.bookSide).toBe("ask");
    expect(children[2]!.dataset.orderbookPrice).toBe("true");
    expect(children[3]!.dataset.bookSide).toBe("bid");
    expect(children[4]!.dataset.orderbookFooter).toBe("true");

    // The header keeps its own row in flow: no overlay, no negative margin, no lifted z-index.
    expect(children[0]!.className).not.toMatch(/\b(absolute|fixed|sticky)\b/);
    expect(children[0]!.className).not.toMatch(/-m[tlbrxy]?-/);
    expect(children[0]!.className).not.toMatch(/\bz-(20|30|40|50)\b/);

    // One spacing step between the header and the first ask, and before the footer's hairline.
    expect(panel.className).toContain("gap-0.5");
    expect(children[4]!.className).toContain("border-t");

    // `flex-col-reverse` stacks the DOM order bottom-up: the best ask sits at the last price and the
    // furthest ask is the row directly under the header.
    expect((children[1]!.firstElementChild as HTMLElement).dataset.index).toBe("0");
    expect((children[1]!.lastElementChild as HTMLElement).dataset.index).toBe("9");
    // The bid block keeps price order, so the tenth bid is the last row of the book.
    expect((children[3]!.firstElementChild as HTMLElement).dataset.index).toBe("0");
    expect((children[3]!.lastElementChild as HTMLElement).dataset.price).toBe("89");
  });

  test("draws the footer as a bar with a hairline and two chip targets", () => {
    const openDetail = mock(() => undefined);
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} onOpenDetail={openDetail} />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]")!;
    const footer = panel.querySelector<HTMLElement>("[data-orderbook-footer]")!;

    expect(footer).not.toBeNull();
    expect(footer.className).toContain("h-8");
    expect(footer.className).toContain("border-t");
    expect(footer.className).toContain("px-2");

    const precision = view.getByRole("button", { name: "Price precision" });
    const expand = view.getByRole("button", { name: "Open full order book" });
    for (const control of [precision, expand]) {
      expect(control.className).toContain("hit-area");
      expect(control.className).toContain("rounded-chip");
      expect(control.className).toContain("hover:bg-(--control-hover-bg)");
      expect(footer.contains(control)).toBe(true);
    }
    // Both controls keep a 24px visual chip inside the 32px bar; `hit-area` lifts the target to 44.
    expect(precision.className).toContain("h-6");
    expect(expand.className).toContain("size-6");
    expect(expand.dataset.orderbookOpenView).toBe("");
    expect(expand.querySelector("svg")).not.toBeNull();

    fireEvent.click(expand);
    expect(openDetail).toHaveBeenCalledTimes(1);
    fireEvent.click(precision);
    expect(view.getByRole("listbox", { name: "Price precision" })).not.toBeNull();
  });

  test("shows only the last price, centred over the book, with no mark line", () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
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
    expect(last!.className).toContain("text-primary");
    expect(block!.className).toContain("py-0.5");
    expect(block!.className).not.toContain("py-px");
    expect(block!.querySelector("[data-orderbook-mark]")).toBeNull();
    expect(block!.children).toHaveLength(1);
  });

  test("paints the last price with the tone its host passes and never a mark tone", () => {
    const up = renderDom(<MobileOrderbook symbol={SYMBOL} lastPriceTone="up" />);
    const upLast = up.container.querySelector<HTMLElement>("[data-orderbook-last]")!;

    expect(upLast.className).toContain("text-data-up");
    expect(upLast.className).not.toContain("text-primary");
    expect(up.container.querySelector("[data-orderbook-mark]")).toBeNull();
    cleanup();

    const down = renderDom(<MobileOrderbook symbol={SYMBOL} lastPriceTone="down" />);
    expect(down.container.querySelector<HTMLElement>("[data-orderbook-last]")!.className).toContain(
      "text-data-down",
    );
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
    expect(view.queryByRole("combobox", { name: "Aggregation" })).toBeNull();
    expect(panel.querySelector("select")).toBeNull();
  });

  test("squares the row paint and keeps the card clip", () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]")!;
    const row = panel.querySelector<HTMLElement>('[data-orderbook-row][data-price="98"]')!;
    const fill = row.querySelector<HTMLElement>('[style*="scaleX"]')!;

    // The tint is edge-to-edge, so stacked levels read as one column instead of capsules.
    expect(fill).not.toBeNull();
    expect(row.className).not.toContain("rounded");
    expect(fill.className).not.toContain("rounded");

    // The clip that rounds the first and last row still lives on the containers.
    expect(panel.className).toContain("overflow-hidden");
    const sides = Array.from(panel.querySelectorAll<HTMLElement>("[data-book-side]"));
    expect(sides).toHaveLength(2);
    for (const side of sides) {
      expect(side.className).toContain("overflow-hidden");
      // No shrink floor on a block: nothing may take a level out of the clip.
      expect(side.className).not.toContain("min-h-0");
      expect(side.className).not.toContain("flex-1");
    }
  });

  test("keeps the shared default aggregation while the footer exposes price precision", () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const ask = view.container.querySelector<HTMLElement>('[data-orderbook-row][data-price="102"]');
    const trigger = view.getByRole("button", { name: "Price precision" });

    expect(trigger.dataset.orderbookPrecision).toBeDefined();
    expect(trigger.getAttribute("aria-haspopup")).toBe("listbox");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(view.container.querySelector("select")).toBeNull();
    expect(useTradeUIStore.getState().nSigFigs).toBe(DEFAULT_SIG_FIGS);
    expect(ask?.textContent).toContain("102.00");
  });

  test("opens an anchored precision menu instead of a sheet and applies the chosen value", () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const trigger = view.getByRole("button", { name: "Price precision" });

    fireEvent.click(trigger);

    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(view.queryByRole("dialog")).toBeNull();

    const list = view.getByRole("listbox", { name: "Price precision" });
    const panel = view.container.querySelector("[data-orderbook-panel]");
    expect(panel!.contains(list)).toBe(false);
    expect(list.parentElement?.id).toBe("overlay-root");

    const options = view.getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["0.01", "0.1", "1", "10", "Raw"]);
    expect(options[0]!.getAttribute("aria-selected")).toBe("true");
    expect(options[4]!.getAttribute("aria-selected")).toBe("false");
    expect(list.querySelector("svg")).toBeNull();

    // Compact rows: 32px visual height, 44px target from the hit-area expansion.
    for (const option of options) {
      expect(option.className).toContain("hit-area");
      expect(option.className).toContain("h-8");
      expect(option.className).not.toMatch(/\bh-(10|11|44)\b/);
    }
    expect(list.className).toContain("max-h-48");
    expect(list.className).toContain("overflow-y-auto");

    fireEvent.pointerDown(options[1]!);
    fireEvent.click(options[1]!);

    expect(useTradeUIStore.getState().nSigFigs).toBe(4);
    expect(view.queryByRole("listbox")).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.textContent).toContain("0.1");
  });

  test("dismisses the precision menu on Escape and outside press, returning focus to the trigger", () => {
    const view = renderDom(<MobileOrderbook symbol={SYMBOL} />);
    const trigger = view.getByRole("button", { name: "Price precision" });

    fireEvent.click(trigger);
    fireEvent.keyDown(view.getByRole("option", { name: "Raw" }), { key: "Escape" });

    expect(view.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(useTradeUIStore.getState().nSigFigs).toBe(DEFAULT_SIG_FIGS);

    fireEvent.click(trigger);
    expect(view.queryByRole("listbox")).not.toBeNull();

    fireEvent.pointerDown(document.body);

    expect(view.queryByRole("listbox")).toBeNull();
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

  test("puts the column header and every pair on one book grid", () => {
    const view = renderDom(<MobileOrderbookDetail symbol={SYMBOL} />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]")!;
    const columns = panel.querySelector<HTMLElement>("[data-orderbook-columns]")!;
    const pair = panel.querySelector<HTMLElement>("[data-orderbook-pair]")!;

    expect(columns.className).toContain(BOOK_GRID_CLASS);
    expect(pair.className).toContain(BOOK_GRID_CLASS);
    expect(columns.className).toContain(BOOK_ROW_HEIGHT_CLASS);
    expect(pair.querySelector<HTMLElement>("[data-orderbook-row]")!.className).toContain(
      BOOK_ROW_HEIGHT_CLASS,
    );

    expect(columns.children).toHaveLength(5);
    expect(columns.children[2]!.className).toContain(BOOK_DIVIDER_CLASS);
    expect(pair.children[1]!.className).toContain(BOOK_DIVIDER_CLASS);

    for (const [role, roleClass] of Object.entries(BOOK_CELL_CLASS)) {
      expect(columns.querySelector(`[data-book-cell="${role}"]`)!.className).toContain(roleClass);
      expect(pair.querySelector(`[data-book-cell="${role}"]`)!.className).toContain(roleClass);
    }
  });

  test("keeps the row paint square on both halves while the panel owns the corner", () => {
    scenario = {
      orderbook: {
        bids: [level(98, 1, 1), level(97, 2, 3)],
        asks: [level(102, 1, 1), level(103, 2, 3), level(104, 3, 6)],
        spread: 4,
        spreadPercent: 4,
        midPrice: 100,
      },
      error: null,
    };
    const view = renderDom(<MobileOrderbookDetail symbol={SYMBOL} />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]")!;

    const rows = Array.from(panel.querySelectorAll<HTMLElement>("[data-orderbook-row]"));
    expect(rows).toHaveLength(5);
    for (const row of rows) {
      // Stacked levels read as one column, so the depth paint is square on either half.
      expect(row.className).not.toContain("rounded");
      const fill = row.querySelector<HTMLElement>('[style*="scaleX"]')!;
      expect(fill).not.toBeNull();
      expect(fill.className).not.toContain("rounded");
      expect(fill.className).toContain(row.dataset.side === "bid" ? "end-0" : "start-0");
    }

    for (const pair of panel.querySelectorAll<HTMLElement>("[data-orderbook-pair]")) {
      expect(pair.className).not.toContain("rounded");
    }

    // The short half's placeholder is the same square paint as a filled row.
    const emptyHalf = panel.querySelector<HTMLElement>(`span.${BOOK_EMPTY_HALF_CLASS}`);
    expect(emptyHalf).not.toBeNull();
    expect(emptyHalf!.className).not.toContain("rounded");

    // The clip that rounds the first and last row still lives on the panel.
    expect(panel.className).toContain("overflow-hidden");
  });

  test("closes the band beside the centre divider and keeps the halves' own padding", () => {
    const view = renderDom(<MobileOrderbookDetail symbol={SYMBOL} />);
    const panel = view.container.querySelector<HTMLElement>("[data-orderbook-panel]")!;
    const columns = panel.querySelector<HTMLElement>("[data-orderbook-columns]")!;
    const pair = panel.querySelector<HTMLElement>("[data-orderbook-pair]")!;

    // One shared template for head and rows, with no gutter to open a band on either side of the line.
    for (const grid of [columns, pair]) {
      expect(grid.className).toContain(BOOK_GRID_CLASS);
      expect(grid.className).toContain(ZERO_GAP_CLASS);
    }

    for (const side of ["bid", "ask"] as const) {
      const row = pair.querySelector<HTMLElement>(`[data-book-side="${side}"]`)!;
      const fill = row.querySelector<HTMLElement>('[style*="scaleX"]')!;
      // The row pads nothing, so the fill's anchored edge is the half's edge, touching the divider.
      expect(row.className).not.toMatch(/\b(?:p|px|py|ps|pe|pt|pb|pl|pr)-/);
      expect(fill.className).toContain(side === "bid" ? "end-0" : "start-0");
    }

    // The digits keep their inset from the hairline through cell padding, not through a grid gap.
    const rowPrice = pair.querySelector<HTMLElement>('[data-book-cell="bid-price"]')!;
    const headPrice = columns.querySelector<HTMLElement>('[data-book-cell="bid-price"]')!;
    expect(rowPrice.className).toMatch(/\bpx-1\b/);
    expect(headPrice.className).toMatch(/\bpx-1\b/);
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
    expect(fills.some((span) => span.className.includes("bg-gain"))).toBe(true);
    expect(fills.some((span) => span.className.includes("bg-loss"))).toBe(true);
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
    // The placeholder counts the same rows as the book: ten asks, the last line, ten bids.
    const slots = Array.from(panel!.querySelectorAll("div")).filter((node) =>
      node.className.includes("h-[1.125rem]"),
    );
    expect(slots).toHaveLength(21);
    expect(panel!.className).toContain("gap-0.5");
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
