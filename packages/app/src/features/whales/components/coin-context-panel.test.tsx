/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

import { cleanup, renderDom } from "../../../../test/render";
import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import { market, position } from "../../../test/fixtures";

import * as allMidsModule from "@/features/trade/hooks/use-all-mids";
import * as candleHistoryModule from "@/features/trade/hooks/use-candle-history";
import * as liveAssetCtxModule from "@/features/trade/hooks/use-live-asset-ctx";
import * as metaModule from "@/features/trade/hooks/use-hyperliquid-meta";
import * as portfolioModule from "@/features/portfolio/hooks/use-portfolio-data";
import * as coinMarketModule from "../hooks/use-coin-market";
import * as summaryModule from "../hooks/use-whale-coin-summary";
import * as dialogModule from "./coin-price-dialog";
import * as donutModule from "./long-short-donut";

const WHALE_A = "0x00000000000000000000000000000000000000a1";
const WHALE_B = "0x00000000000000000000000000000000000000b2";

const ROWS = [
  position({
    userAddress: WHALE_A,
    coin: "BTC",
    side: "buy",
    notionalUsd: 120_000,
  }),
  position({
    userAddress: WHALE_B,
    coin: "BTC",
    side: "sell",
    notionalUsd: 80_000,
  }),
];

const CANDLES = [
  { time: 1, open: 100, high: 101, low: 99, close: 100, volume: 1 },
  { time: 2, open: 100, high: 111, low: 99, close: 110, volume: 1 },
];

const LIVE_CTX = {
  markPx: 61_000,
  prevDayPx: 60_000,
  funding: 0.0001,
  dayNtlVlm: 1_000_000_000,
  openInterest: 100,
  oraclePx: 61_000,
};

const CANONICAL_BTC = market({ markPx: "45018", prevDayPx: "45000" });

const DELISTED_BUILDER_BTC = [
  market({
    rawCoin: "flx:BTC",
    dexPrefix: "flx",
    isHip3: true,
    isDelisted: true,
    assetId: 120009,
    markPx: "70000",
    prevDayPx: "70000",
  }),
  market({
    rawCoin: "hyna:BTC",
    dexPrefix: "hyna",
    isHip3: true,
    isDelisted: true,
    assetId: 140000,
    markPx: "70000",
    prevDayPx: "70000",
  }),
  market({
    rawCoin: "cash:BTC",
    dexPrefix: "cash",
    isHip3: true,
    isDelisted: true,
    assetId: 170013,
    markPx: "70000",
    prevDayPx: "70000",
  }),
];

const VIEW = {
  race: {
    wallets: 2,
    positions: 2,
    long: { wallets: 1, positions: 1, notionalUsd: 120_000 },
    short: { wallets: 1, positions: 1, notionalUsd: 80_000 },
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
  cards: ROWS,
  hiddenCards: 0,
  moreLabel: null,
  subject: null,
  markPx: 70_000,
};

interface SummaryOptions {
  coin: string;
  address?: string | undefined;
  markPx?: number | null | undefined;
}

const summaryCalls: SummaryOptions[] = [];
const scopes: ModuleStubScope[] = [];

let metaMarkPx = "70000";
let metaPrevDayPx = "70000";
let metaMarkets: Array<ReturnType<typeof market>> | undefined;
let liveCtx: typeof LIVE_CTX | undefined;
let liveMid: number | undefined;
let liveCtxCoin: string | undefined;
let liveMidKey: string | undefined;

beforeAll(() => {
  scopes.push(
    stubModule(metaModule, () => ({
      useHyperliquidMeta: () => ({
        meta: metaMarkets ?? [market({ markPx: metaMarkPx, prevDayPx: metaPrevDayPx })],
      }),
    })),
    stubModule(liveAssetCtxModule, () => ({
      useLiveAssetCtx: (coin: string) => {
        liveCtxCoin = coin;
        return liveCtx;
      },
    })),
    stubModule(allMidsModule, () => ({
      useLiveMidPrice: (key: string) => {
        liveMidKey = key;
        return liveMid;
      },
    })),
    stubModule(coinMarketModule, () => ({
      useCoinMarket: () => ({
        rows: ROWS,
        data: ROWS,
        isLoading: false,
        isError: false,
        refetch: async () => undefined,
      }),
    })),
    stubModule(summaryModule, () => ({
      useWhaleCoinSummary: (options: SummaryOptions) => {
        summaryCalls.push(options);
        return {
          ...VIEW,
          summary: undefined,
          isLoading: false,
          isError: false,
          error: null,
        };
      },
    })),
    stubModule(portfolioModule, () => ({
      useWhaleClearinghouseState: () => ({ data: undefined }),
    })),
    stubModule(candleHistoryModule, () => ({
      useCandleHistory: () => ({
        data: CANDLES,
        state: { status: "ready", data: CANDLES, stale: false },
        refetch: async () => undefined,
      }),
    })),
    stubModule(dialogModule, () => ({
      CoinPriceDialog: () => null,
    })),
    stubModule(donutModule, () => ({
      LongShortDonut: () => <div data-testid="donut" />,
    })),
  );
});

const panelSpecifier = "./coin-context-panel?isolated";
const { CoinContextPanel } = (await import(
  panelSpecifier
)) as typeof import("./coin-context-panel");

function renderPanel() {
  return renderDom(
    <MemoryRouter initialEntries={["/whales"]}>
      <Routes>
        <Route path="/whales" element={<CoinContextPanel id="BTC" />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function waitForHeader(container: HTMLElement): Promise<void> {
  await waitFor(() => {
    expect(container.querySelector("h2")?.textContent).toBe("BTC");
  });
}

beforeEach(() => {
  metaMarkPx = "70000";
  metaPrevDayPx = "70000";
  metaMarkets = undefined;
  liveCtx = undefined;
  liveMid = undefined;
  liveCtxCoin = undefined;
  liveMidKey = undefined;
  summaryCalls.length = 0;
});

afterEach(() => {
  cleanup();
});

afterAll(() => {
  for (const scope of scopes) scope.restore();
});

describe("CoinContextPanel live-only price", () => {
  test("shows loading instead of stale meta and summary marks while whale stats still render", async () => {
    const view = renderPanel();
    await waitForHeader(view.container);
    const text = view.container.textContent ?? "";

    expect(text).not.toContain("$70,000.00");
    expect(text).not.toContain("+0.00%");
    expect(
      view.container.querySelectorAll('[aria-busy="true"] [data-slot="skeleton"]').length,
    ).toBe(2);
    expect(summaryCalls.at(-1)?.markPx).toBeNull();
    expect(text).toContain("2 whales");
    expect(text).toContain("$120K long / $80K short");
    expect(text).toContain("2 positions");
    expect(
      view.container.querySelector('[aria-label="Whales by tracked notional"]'),
    ).not.toBeNull();
  });

  test("uses the live WS mark when the live mid is absent", async () => {
    metaPrevDayPx = "60000";
    liveCtx = LIVE_CTX;
    const view = renderPanel();
    await waitForHeader(view.container);
    const text = view.container.textContent ?? "";

    expect(text).toContain("$61,000.00");
    expect(text).toContain("+1.67%");
    expect(text).not.toContain("$70,000.00");
    expect(summaryCalls.at(-1)?.markPx).toBe(61_000);
  });

  test("prefers the live mid over the live WS mark for price, change, and summary", async () => {
    liveCtx = LIVE_CTX;
    liveMid = 62_000;
    const view = renderPanel();
    await waitForHeader(view.container);
    const text = view.container.textContent ?? "";

    expect(text).toContain("$62,000.00");
    expect(text).toContain("+3.33%");
    expect(text).not.toContain("$61,000.00");
    expect(summaryCalls.at(-1)?.markPx).toBe(62_000);
  });

  test("keeps the live price without fabricating a change from meta prevDay", async () => {
    metaPrevDayPx = "60000";
    liveMid = 61_000;
    const view = renderPanel();
    await waitForHeader(view.container);
    const headerText = view.container.querySelector("header")?.textContent ?? "";

    expect(headerText).toContain("$61,000.00");
    expect(headerText).not.toContain("%");
    expect(view.container.querySelector('[aria-busy="true"]')).toBeNull();
  });

  test("resolves canonical BTC ahead of trailing delisted builder BTC markets", async () => {
    metaMarkets = [CANONICAL_BTC, ...DELISTED_BUILDER_BTC];
    const view = renderPanel();
    await waitForHeader(view.container);
    const text = view.container.textContent ?? "";

    expect(liveCtxCoin).toBe("BTC");
    expect(liveMidKey).toBe("BTC");
    expect(text).not.toContain("$70,000.00");
    expect(text).not.toContain("$45,018.00");
    expect(text).not.toContain("+0.00%");
    expect(
      view.container.querySelectorAll('[aria-busy="true"] [data-slot="skeleton"]').length,
    ).toBe(2);
    expect(summaryCalls.at(-1)?.markPx).toBeNull();
  });

  test("shows canonical BTC live price and change without delisted cash:BTC meta", async () => {
    metaMarkets = [CANONICAL_BTC, ...DELISTED_BUILDER_BTC];
    liveCtx = { ...LIVE_CTX, markPx: 45_018, prevDayPx: 44_000 };
    const view = renderPanel();
    await waitForHeader(view.container);
    const text = view.container.textContent ?? "";

    expect(liveCtxCoin).toBe("BTC");
    expect(liveMidKey).toBe("BTC");
    expect(text).toContain("$45,018.00");
    expect(text).toContain("+2.31%");
    expect(text).not.toContain("$70,000.00");
    expect(text).not.toContain("+0.00%");
    expect(text).not.toContain("+0.04%");
    expect(summaryCalls.at(-1)?.markPx).toBe(45_018);
  });
});
