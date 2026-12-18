/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import type { ChartDataPoint } from "@0xsignal/shared";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import type { AsyncState } from "@/lib/async-state";
import type { WhaleCoinView } from "../lib/coin-models";

import * as preloadChartModule from "@/features/chart/lib/preload-chart";
import * as candleHistoryModule from "@/features/trade/hooks/use-candle-history";
import * as dialogModule from "./coin-price-dialog";

interface CandleResult {
  data: ChartDataPoint[] | undefined;
  state: AsyncState<ChartDataPoint[]>;
  refetch: () => Promise<void>;
}

const CANDLES: ChartDataPoint[] = [
  { time: 1, open: 100, high: 101, low: 99, close: 100, volume: 1 },
  { time: 2, open: 100, high: 111, low: 99, close: 110, volume: 1 },
];

const VIEW: WhaleCoinView = {
  race: {
    wallets: 0,
    positions: 0,
    long: { wallets: 0, positions: 0, notionalUsd: 0 },
    short: { wallets: 0, positions: 0, notionalUsd: 0 },
    missingLiquidationPx: 0,
  },
  ladder: {
    long: [],
    short: [],
    atRisk: [],
    subject: null,
    truncated: { long: false, short: false },
  },
  atRisk: [],
  cards: [],
  hiddenCards: 0,
  moreLabel: null,
  subject: null,
  markPx: null,
};

interface CandleCall {
  symbol: string;
  interval: string;
  limit: number;
  enabled: boolean;
  options: unknown;
}

const candleCalls: CandleCall[] = [];
const dialogCalls: Array<{ coin: string; markPx: number | null; open: boolean }> = [];
let preloadCalls = 0;
let candleResult: CandleResult = {
  data: CANDLES,
  state: { status: "ready", data: CANDLES, stale: false },
  refetch: async () => undefined,
};
let preloadScope: ModuleStubScope;
let candleScope: ModuleStubScope;
let dialogScope: ModuleStubScope;

beforeAll(() => {
  preloadScope = stubModule(preloadChartModule, () => ({
    preloadChartChunk: () => {
      preloadCalls += 1;
      return Promise.resolve({});
    },
  }));
  candleScope = stubModule(candleHistoryModule, () => ({
    useCandleHistory: (
      symbol: string,
      interval: string,
      limit: number,
      enabled: boolean,
      options: unknown,
    ): CandleResult => {
      candleCalls.push({ symbol, interval, limit, enabled, options });
      return candleResult;
    },
  }));
  dialogScope = stubModule(dialogModule, () => ({
    CoinPriceDialog: (props: { coin: string; markPx: number | null; open: boolean }) => {
      dialogCalls.push({ coin: props.coin, markPx: props.markPx, open: props.open });
      return props.open ? <div data-testid="coin-dialog" data-coin={props.coin} /> : null;
    },
  }));
});

const chartSpecifier = "./coin-price-chart?isolated";
const { CoinPriceChart } = (await import(chartSpecifier)) as typeof import("./coin-price-chart");

interface ChartOverrides {
  coin?: string;
  liveMid?: number | null;
  liveMarkPx?: number | null;
  change24h?: number | null;
  view?: WhaleCoinView;
}

function chartElement({
  coin = "BTC",
  liveMid = null,
  liveMarkPx = null,
  change24h = null,
  view = VIEW,
}: ChartOverrides = {}) {
  return (
    <CoinPriceChart
      coin={coin}
      liveMid={liveMid}
      liveMarkPx={liveMarkPx}
      change24h={change24h}
      view={view}
      address={undefined}
      subjectPosition={undefined}
    />
  );
}

beforeEach(() => {
  preloadCalls = 0;
  candleCalls.length = 0;
  dialogCalls.length = 0;
  candleResult = {
    data: CANDLES,
    state: { status: "ready", data: CANDLES, stale: false },
    refetch: async () => undefined,
  };
});

afterEach(() => {
  cleanup();
});

afterAll(() => {
  preloadScope.restore();
  candleScope.restore();
  dialogScope.restore();
});

describe("CoinPriceChart", () => {
  test("renders a sparkline skeleton while the candle query is pending", () => {
    candleResult = {
      data: undefined,
      state: { status: "loading" },
      refetch: async () => undefined,
    };

    const view = renderDom(chartElement());
    const region = view.container.querySelector<HTMLElement>('[aria-label="BTC price history"]');

    expect(region?.getAttribute("aria-busy")).toBe("true");
    expect(region?.querySelector('[data-slot="skeleton"]')).not.toBeNull();
    expect(candleCalls.at(-1)).toMatchObject({
      symbol: "BTC",
      interval: "1h",
      limit: 48,
      enabled: true,
      options: { staleTime: 30_000, refetchInterval: 60_000 },
    });
  });

  test("overlays liveMid on the final point and passes the chosen price to the dialog", () => {
    const view = renderDom(chartElement({ liveMid: 90, liveMarkPx: 400 }));
    const line = (): string | null | undefined =>
      view.container.querySelector('svg path[fill="none"]')?.getAttribute("d");
    const firstPath = line();

    expect(dialogCalls.at(-1)?.markPx).toBe(90);
    expect(view.container.textContent).toContain("$90.00");

    view.rerender(chartElement({ liveMid: 200, liveMarkPx: 400 }));

    expect(line()).not.toBe(firstPath);
    expect(dialogCalls.at(-1)?.markPx).toBe(200);
    expect(view.container.textContent).toContain("$200.00");
  });

  test("a live WS mark is used without a live mid and ignores the stale meta mark", () => {
    const view = renderDom(
      chartElement({ liveMid: null, liveMarkPx: 250, view: { ...VIEW, markPx: 70_000 } }),
    );

    expect(dialogCalls.at(-1)?.markPx).toBe(250);
    expect(view.container.textContent).toContain("$250.00");
    expect(view.container.textContent).not.toContain("$70,000.00");
  });

  test("shows loading instead of stale meta and candle values when no live quote exists", () => {
    const view = renderDom(
      chartElement({
        liveMid: null,
        liveMarkPx: null,
        change24h: 0,
        view: { ...VIEW, markPx: 70_000 },
      }),
    );
    const text = view.container.textContent ?? "";

    expect(text).not.toContain("$70,000.00");
    expect(text).not.toContain("+0.00%");
    expect(text).not.toContain("$110.00");
    expect(view.container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(
      view.container.querySelectorAll('[aria-busy="true"] [data-slot="skeleton"]').length,
    ).toBe(2);
    expect(dialogCalls.at(-1)?.markPx).toBeNull();
  });

  test("hides the delta while keeping a live price when change24h is missing", () => {
    const view = renderDom(chartElement({ liveMid: 250, change24h: null }));
    const text = view.container.textContent ?? "";

    expect(text).toContain("$250.00");
    expect(text).not.toContain("%");
    expect(view.container.querySelector('[aria-busy="true"]')).toBeNull();
  });

  test("preloads the chart chunk on pointer, hover, and focus intent", () => {
    const view = renderDom(chartElement());
    const trigger = view.getByRole("button", { name: "Open BTC chart" });

    expect(preloadCalls).toBe(0);

    fireEvent.mouseEnter(trigger);
    expect(preloadCalls).toBe(1);
    fireEvent.focus(trigger);
    expect(preloadCalls).toBe(2);
    fireEvent.pointerDown(trigger);
    expect(preloadCalls).toBe(3);
  });

  test("switching coin closes the dialog and queries the new symbol", () => {
    const view = renderDom(chartElement());

    fireEvent.click(view.getByRole("button", { name: "Open BTC chart" }));
    expect(document.querySelector('[data-testid="coin-dialog"]')).not.toBeNull();
    expect(dialogCalls.at(-1)?.open).toBe(true);

    view.rerender(chartElement({ coin: "ETH" }));

    expect(document.querySelector('[data-testid="coin-dialog"]')).toBeNull();
    expect(dialogCalls.at(-1)?.open).toBe(false);
    expect(candleCalls.at(-1)?.symbol).toBe("ETH");
  });
});
