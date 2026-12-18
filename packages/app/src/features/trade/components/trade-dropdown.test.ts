/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterEach, describe, expect, test } from "bun:test";
import { act, waitFor } from "@testing-library/react";
import { createElement } from "react";

import type { AggregatedMarket } from "@0xsignal/shared";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import { buildPrecisionMap, lookupPrecision } from "../hooks/use-hyperliquid-meta";
import { selectListedAssets } from "../hooks/use-trade-list";
import { useVisibleCoinWindow } from "../hooks/use-visible-coin-window";
import { buildMarketRows } from "../lib/market-row-data";
import { defaultRowHeightPx } from "../lib/overlay-position";
import type { VisibleCoinRows } from "../lib/visible-coins";
import { shouldSubscribeAllMids } from "../utils/trade-dropdown";
import { calculatePxDecimals } from "../utils/trade-formatters";
import { TradeDropdownPanel } from "./trade-dropdown-panel";

afterEach(cleanup);

const market = (overrides: Partial<AggregatedMarket> = {}): AggregatedMarket => ({
  coin: "BTC",
  rawCoin: "BTC",
  displaySymbol: "BTC-USDC",
  dexPrefix: null,
  isHip3: false,
  quoteCurrency: "USDC",
  name: "BTC",
  category: "crypto",
  displayCategory: "Crypto",
  isDelisted: false,
  dex: "",
  assetId: 0,
  marketType: "perp",
  markPx: "100",
  prevDayPx: "100",
  openInterest: "0",
  funding: "0",
  dayNtlVlm: "1000000",
  maxLeverage: 10,
  szDecimals: 4,
  ...overrides,
});

const coins = (rows: readonly AggregatedMarket[]): string[] => rows.map((row) => row.coin);

describe("shared market list select", () => {
  test("the select drops a delisted row even when it has volume", () => {
    const payload = [
      market({ coin: "BTC" }),
      market({ coin: "OLD", isDelisted: true, dayNtlVlm: "999999" }),
    ];

    expect(coins(selectListedAssets(payload).assets)).toEqual(["BTC"]);
  });

  test("the select keeps a zero-volume row because liveness is the dropdown's concern", () => {
    const payload = [market({ coin: "BTC" }), market({ coin: "DEAD", dayNtlVlm: "0.0" })];

    expect(coins(selectListedAssets(payload).assets)).toEqual(["BTC", "DEAD"]);
  });
});

describe("builder-dex precision", () => {
  test("a builder-dex lookup returns the parsed value instead of the default", () => {
    const map = buildPrecisionMap([
      market({
        coin: "YEETI",
        rawCoin: "xyz:YEETI",
        dexPrefix: "xyz",
        isHip3: true,
        szDecimals: 2,
        maxLeverage: 20,
      }),
    ]);

    const precision = lookupPrecision(map, "xyz:YEETI");

    expect(precision).toEqual({
      pxDecimals: calculatePxDecimals(2),
      szDecimals: 2,
      maxLeverage: 20,
    });
  });
});

describe("all-mids subscription", () => {
  test("subscribes only when the store has no quote for the active coin", () => {
    expect(shouldSubscribeAllMids("BTC", {})).toBe(true);
    expect(shouldSubscribeAllMids("BTC", { BTC: 100 })).toBe(false);
  });
});

function ScrollPanelHarness({
  rows,
  currentSymbol,
}: {
  readonly rows: VisibleCoinRows;
  readonly currentSymbol: string;
}) {
  const { onScroll, scrollRef, rowHeight, range } = useVisibleCoinWindow(rows);
  return createElement(TradeDropdownPanel, {
    query: "",
    onQueryChange: () => {},
    category: "all",
    onCategoryChange: () => {},
    sortBy: "name",
    sortDesc: false,
    onSort: () => {},
    rows,
    currentSymbol,
    dataVersion: 0,
    state: { status: "ready" },
    onRetry: () => {},
    onSelect: () => {},
    onScroll,
    scrollRef,
    rowHeight,
    range,
  });
}

describe("market dropdown scroll", () => {
  test("user scrolling is not snapped back to the active row", async () => {
    const rows = buildMarketRows(
      Array.from({ length: 40 }, (_, index) =>
        market({
          coin: `M${index}`,
          rawCoin: `M${index}`,
          displaySymbol: `M${index}-USDC`,
          name: `M${index}`,
          assetId: index,
        }),
      ),
    ).rows;
    const rowHeight = defaultRowHeightPx();
    const view = renderDom(
      createElement(ScrollPanelHarness, {
        rows,
        currentSymbol: "m39",
      }),
    );
    const scroller = view.container.querySelector<HTMLElement>(".flex-auto.overflow-y-auto");
    expect(scroller).not.toBeNull();
    const element = scroller!;

    expect(element.scrollTop).toBeGreaterThan(0);
    Object.defineProperty(element, "clientHeight", {
      configurable: true,
      value: rowHeight * 10,
    });

    const userScrollTop = rowHeight * 20;
    act(() => {
      element.scrollTop = userScrollTop;
    });
    fireEvent.scroll(element);
    await act(async () => {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
    });

    await waitFor(() => {
      expect(element.querySelector("button")?.textContent).toContain("M12");
    });

    expect(element.scrollTop).toBeCloseTo(userScrollTop, 3);
    view.unmount();
  });
});
