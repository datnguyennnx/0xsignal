/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import type { HistoricalOrderEntry, UserFill } from "@0xsignal/shared";

import { waitFor, within } from "@testing-library/react";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import { stubModule } from "../../../../test/isolate";
import { IndicatorButton } from "@/features/chart/components/indicator-button";
import type { FormFactor } from "@/lib/form-factor";
import type { WhaleCoinView } from "../lib/coin-models";
import type { AtRiskLine } from "../lib/liquidation-ladder";
import type { SubjectPosition } from "./coin-price-dialog";

const COIN = "BTC";
const WHALE = "0x00000000000000000000000000000000000000a1";
const MARK = 1_000;

const ordersData: HistoricalOrderEntry[] = [];
const fillsData: UserFill[] = [];
const requestedOrderAddresses: (string | undefined)[] = [];
const requestedFillAddresses: (string | undefined)[] = [];
let lastPriceLines: unknown;

const settled = <T,>(data: T) => ({
  data,
  isLoading: false,
  isError: false,
  refetch: async () => undefined,
});

const realPortfolioData = await import("@/features/portfolio/hooks/use-portfolio-data");
const realTradingChart = await import("@/features/chart/components/trading-chart");
const realFormFactor = await import("@/lib/form-factor");

let formFactor: FormFactor = "expanded";
let portfolioData: ReturnType<typeof stubModule>;
let tradingChart: ReturnType<typeof stubModule>;
let formFactorModule: ReturnType<typeof stubModule>;

beforeAll(() => {
  portfolioData = stubModule(realPortfolioData, () => ({
    useWhaleHistoricalOrders: (address?: string) => {
      requestedOrderAddresses.push(address);
      return settled(ordersData);
    },
    useWhaleFills: (address?: string) => {
      requestedFillAddresses.push(address);
      return settled(fillsData);
    },
  }));

  tradingChart = stubModule(realTradingChart, () => ({
    TradingChart: ({
      symbol,
      interval,
      onIntervalChange,
      priceLines,
    }: {
      symbol: string;
      interval: string;
      onIntervalChange: (interval: string) => void;
      priceLines?: unknown;
    }) => {
      lastPriceLines = priceLines;
      return (
        <div data-testid="trading-chart" data-symbol={symbol} data-interval={interval}>
          <button type="button" onClick={() => onIntervalChange("4h")}>
            Change interval
          </button>
          <IndicatorButton
            activeIndicators={[]}
            onAddIndicator={() => {}}
            onRemoveIndicator={() => {}}
          />
        </div>
      );
    },
  }));

  formFactorModule = stubModule(realFormFactor, () => ({
    useFormFactor: () => formFactor,
  }));
});

const dialogSpecifier = "./coin-price-dialog?isolated";
const { CoinPriceDialog } = (await import(dialogSpecifier)) as typeof import("./coin-price-dialog");

const AT_RISK: AtRiskLine = {
  side: "long",
  price: 990,
  distancePct: 1,
  notionalUsd: 100,
  walletCount: 1,
  wallets: [WHALE],
  cumulativeNotionalUsd: 100,
};

const VIEW: WhaleCoinView = {
  race: {
    wallets: 1,
    positions: 1,
    long: { wallets: 1, positions: 1, notionalUsd: 100 },
    short: { wallets: 0, positions: 0, notionalUsd: 0 },
    missingLiquidationPx: 0,
  },
  ladder: {
    long: [AT_RISK],
    short: [],
    atRisk: [AT_RISK],
    subject: null,
    truncated: { long: false, short: false },
  },
  atRisk: [AT_RISK],
  cards: [],
  hiddenCards: 0,
  moreLabel: null,
  subject: null,
  markPx: MARK,
};

function subjectPosition(szi: string): SubjectPosition {
  return {
    coin: COIN,
    szi,
    leverage: { type: "cross", value: 10 },
    entryPx: "1000",
    positionValue: "1000",
    unrealizedPnl: "0",
    returnOnEquity: "0",
    liquidationPx: null,
    marginUsed: "100",
    maxLeverage: 50,
    cumFunding: { allTime: "0", sinceOpen: "0", sinceChange: "0" },
  };
}

interface DialogOverrides {
  address?: string;
  subjectPosition?: SubjectPosition;
  coin?: string;
  markPx?: number | null;
  view?: WhaleCoinView;
}

function dialogElement({
  address,
  subjectPosition,
  coin = COIN,
  markPx = MARK,
  view = VIEW,
}: DialogOverrides = {}) {
  return (
    <CoinPriceDialog
      coin={coin}
      address={address}
      view={view}
      markPx={markPx}
      subjectPosition={subjectPosition}
      open
      onOpenChange={() => {}}
    />
  );
}

async function renderDialog(overrides: DialogOverrides = {}) {
  const view = renderDom(dialogElement(overrides));

  await waitFor(() => {
    expect(document.querySelector('[data-testid="trading-chart"]')).not.toBeNull();
  });
  return view;
}

function dialogText(): string {
  const content = document.querySelector<HTMLElement>('[data-slot="dialog-content"]');
  if (content === null) throw new Error("dialog content did not render");
  return content.textContent ?? "";
}

function dialogLayer(node: HTMLElement | null): { token: string; offset: number } {
  const match = /var\((--z-(?:scrim|modal))\) \+ (\d+)/.exec(node?.style.zIndex ?? "");
  if (match === null) throw new Error(`missing dialog layer: ${node?.style.zIndex ?? "none"}`);
  return { token: match[1] ?? "", offset: Number(match[2]) };
}

async function openIndicatorOverlay(): Promise<HTMLElement> {
  const chart = document.querySelector<HTMLElement>('[data-testid="trading-chart"]');
  if (chart === null) throw new Error("chart did not render");
  fireEvent.click(within(chart).getByRole("button", { name: "Indicators" }));
  return waitFor(() => within(document.body).getByRole("dialog", { name: "Indicator Settings" }));
}

afterEach(() => {
  formFactor = "expanded";
  cleanup();
  requestedOrderAddresses.length = 0;
  requestedFillAddresses.length = 0;
  lastPriceLines = undefined;
});

afterAll(() => {
  portfolioData.restore();
  tradingChart.restore();
  formFactorModule.restore();
});

describe("CoinPriceDialog", () => {
  if (typeof document === "undefined") {
    test("fails loudly because the DOM is missing", () => {
      throw new Error(
        "CoinPriceDialog tests need a DOM; test/setup did not install happy-dom. Fail instead of skipping.",
      );
    });
    return;
  }

  test("expanded keeps the workspace dialog instead of a sheet", async () => {
    await renderDialog();

    const content = document.querySelector<HTMLElement>('[data-slot="dialog-content"]');
    expect(content?.dataset.layout).toBe("workspace");
    expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();
    const dialog = within(document.body).getByRole("dialog", {
      name: "BTC chart and order history",
    });
    expect(content).toBe(dialog);
    expect(content?.querySelector('[data-slot="dialog-title"]')).toBeNull();
    expect(content?.querySelector('[class*="border-(--border-subtle)"]')).toBeNull();
    expect(content?.textContent ?? "").not.toContain("BTC chart and order history");
  });

  test("expanded: Indicators opens a scrimmed overlay above the workspace dialog", async () => {
    await renderDialog();
    const outer = document.querySelector<HTMLElement>('[data-slot="dialog-content"]');
    const indicator = await openIndicatorOverlay();

    const overlays = Array.from(
      document.querySelectorAll<HTMLElement>('[data-slot="dialog-overlay"]'),
    );
    const outerOverlay = overlays.find((node) => dialogLayer(node).offset === 0);
    const indicatorOverlay = overlays.find((node) => dialogLayer(node).offset === 10);

    expect(outerOverlay?.className).toContain("scrim");
    expect(indicatorOverlay?.className).toContain("scrim");
    expect(indicatorOverlay?.hidden).toBe(false);
    expect(dialogLayer(outer)).toEqual({ token: "--z-modal", offset: 0 });
    expect(dialogLayer(indicator)).toEqual({ token: "--z-modal", offset: 10 });
    expect(dialogLayer(outerOverlay ?? null)).toEqual({ token: "--z-scrim", offset: 0 });
    expect(dialogLayer(indicatorOverlay ?? null)).toEqual({ token: "--z-scrim", offset: 10 });
  });

  test("compact: Indicators opens a scrimmed overlay above the coin sheet", async () => {
    formFactor = "compact";
    await renderDialog();
    const sheet = document.querySelector<HTMLElement>('[data-presentation="sheet"]');
    const indicator = await openIndicatorOverlay();

    const overlay = document.querySelector<HTMLElement>('[data-slot="dialog-overlay"]');
    expect(dialogLayer(sheet)).toEqual({ token: "--z-modal", offset: 0 });
    expect(overlay?.className).toContain("scrim");
    expect(overlay?.hidden).toBe(false);
    expect(dialogLayer(overlay)).toEqual({ token: "--z-scrim", offset: 10 });
    expect(dialogLayer(indicator)).toEqual({ token: "--z-modal", offset: 10 });

    const trigger = document.querySelector<HTMLButtonElement>(
      '[data-testid="trading-chart"] button[aria-pressed]',
    );
    expect(trigger?.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(overlay!);
    await waitFor(() => {
      expect(trigger?.getAttribute("aria-pressed")).toBe("false");
    });
    expect(document.querySelector('[data-presentation="sheet"]')).toBe(sheet);
  });

  test("compact renders the chart and history in one full-height sheet", async () => {
    formFactor = "compact";
    await renderDialog();

    const sheet = document.querySelector<HTMLElement>('[data-presentation="sheet"]');
    expect(sheet).not.toBeNull();
    expect(sheet?.dataset.detent).toBe("full");
    expect(document.querySelector('[data-slot="dialog-content"]')).toBeNull();
    const dialog = within(document.body).getByRole("dialog", {
      name: "BTC chart and order history",
    });
    expect(sheet).toBe(dialog);
    expect(sheet?.querySelector("[data-sheet-drag-handle]")).not.toBeNull();
    expect(sheet?.querySelector("[data-sheet-header]")).toBeNull();
    expect(sheet?.querySelector('[data-slot="dialog-title"]')).toBeNull();
    expect(sheet?.querySelector('[class*="border-(--border-subtle)"]')).toBeNull();
    expect(sheet?.querySelector('[aria-label="Liquidation cascade"]')).not.toBeNull();
    expect(sheet?.querySelector('[aria-label="BTC orders and fills"]')).not.toBeNull();

    const text = sheet?.textContent ?? "";
    expect(text).not.toContain("BTC chart and order history");
    expect(text).toContain("Open from a whale profile to inspect orders and fills");
  });

  test("no address renders the ladder and prompt without mounting the history rail", async () => {
    await renderDialog();

    const cascade = document.querySelector<HTMLElement>('[aria-label="Liquidation cascade"]');
    expect(cascade).not.toBeNull();
    expect(cascade?.textContent).toContain("liq $990.00");

    const text = dialogText();
    expect(text).toContain("Open from a whale profile to inspect orders and fills");
    expect(text).not.toContain("Orders building");
    expect(text).not.toContain("All orders");
    expect(requestedOrderAddresses).toEqual([]);
    expect(requestedFillAddresses.filter((address) => address !== undefined)).toEqual([]);
  });

  test("does not derive chart lines from the stale view mark when markPx is missing", async () => {
    await renderDialog({ markPx: null });

    expect(lastPriceLines).toBeUndefined();
  });

  test("derives chart lines from the live mark when present", async () => {
    await renderDialog({ markPx: MARK });

    expect(Array.isArray(lastPriceLines)).toBe(true);
    if (!Array.isArray(lastPriceLines)) throw new Error("price lines did not render");
    expect(lastPriceLines.length).toBeGreaterThan(0);
  });

  test("a short subject focuses the rail on short orders", async () => {
    await renderDialog({ address: WHALE, subjectPosition: subjectPosition("-2") });

    const text = dialogText();
    expect(text).toContain("Orders building the current Short position");
    expect(text).toContain("All orders");
  });

  test("a long subject focuses the rail on long orders", async () => {
    await renderDialog({ address: WHALE, subjectPosition: subjectPosition("2") });

    const text = dialogText();
    expect(text).toContain("Orders building the current Long position");
    expect(text).toContain("All orders");
  });

  test("a zero-size subject leaves the rail unfocused", async () => {
    await renderDialog({ address: WHALE, subjectPosition: subjectPosition("0") });

    const text = dialogText();
    expect(text).not.toContain("Orders building");
    expect(text).not.toContain("All orders");
    expect(text).toContain("No orders for BTC");
  });

  test("switching coin resets the chart interval", async () => {
    const view = await renderDialog({ address: WHALE });
    const changeInterval = document.querySelector<HTMLButtonElement>(
      '[data-testid="trading-chart"] button',
    );
    if (changeInterval === null) throw new Error("interval control did not render");

    fireEvent.click(changeInterval);
    await waitFor(() => {
      expect(
        document.querySelector<HTMLElement>('[data-testid="trading-chart"]')?.dataset.interval,
      ).toBe("4h");
    });

    view.rerender(dialogElement({ address: WHALE, coin: "ETH" }));
    await waitFor(() => {
      expect(
        document.querySelector<HTMLElement>('[data-testid="trading-chart"]')?.dataset.symbol,
      ).toBe("ETH");
    });
    expect(
      document.querySelector<HTMLElement>('[data-testid="trading-chart"]')?.dataset.interval,
    ).toBe("1h");
  });
});
