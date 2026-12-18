/// <reference types="bun-types" />
import { restoreDomGlobals } from "../../../../test/setup";
import { afterEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import type {
  WhaleCoinSummary,
  WhaleLiquidationRow,
  WhalePosition,
  WhaleSubjectRank,
} from "@0xsignal/shared";

import { stubFetch, position } from "../../../test/fixtures";
import { cleanup } from "../../../../test/render";

import { buildWhaleCoinView } from "../lib/coin-models";
import {
  coinSummaryRefetchInterval,
  useWhaleCoinSummary,
  type UseWhaleCoinSummaryOptions,
} from "./use-whale-coin-summary";

const MARK = 1_000;

const ALICE = "0x00000000000000000000000000000000000000a1";
const BOB = "0x00000000000000000000000000000000000000b2";
const CAROL = "0x00000000000000000000000000000000000000c3";
const DAVE = "0x00000000000000000000000000000000000000d4";
const ERIN = "0x00000000000000000000000000000000000000e5";
const FRANK = "0x00000000000000000000000000000000000000f6";
const GRACE = "0x0000000000000000000000000000000000000107";
const HEIDI = "0x0000000000000000000000000000000000000118";
const IVY = "0x0000000000000000000000000000000000000129";

function wallet(index: number): string {
  return `0x${String(index).padStart(40, "0")}`;
}

function liquidationRow(overrides: Partial<WhaleLiquidationRow> = {}): WhaleLiquidationRow {
  return {
    userAddress: ALICE,
    side: "long",
    liquidationPx: 990,
    entryPx: 1_000,
    notionalUsd: 100,
    distancePct: 1,
    ...overrides,
  };
}

const LONG_ROWS: WhaleLiquidationRow[] = [
  liquidationRow({ userAddress: ALICE, liquidationPx: 990, notionalUsd: 100 }),
  liquidationRow({ userAddress: BOB, liquidationPx: 990.4, notionalUsd: 300 }),
  liquidationRow({ userAddress: CAROL, liquidationPx: 980, notionalUsd: 200 }),
  liquidationRow({ userAddress: DAVE, liquidationPx: 970, notionalUsd: 150 }),
  liquidationRow({ userAddress: ERIN, liquidationPx: 960, notionalUsd: 100 }),
  liquidationRow({ userAddress: FRANK, liquidationPx: 950, notionalUsd: 100 }),
  liquidationRow({ userAddress: GRACE, liquidationPx: 940, notionalUsd: 100 }),
  liquidationRow({ userAddress: HEIDI, liquidationPx: 930, notionalUsd: 100 }),
];

const SHORT_ROWS: WhaleLiquidationRow[] = [
  liquidationRow({ userAddress: BOB, side: "short", liquidationPx: 1_010 }),
  liquidationRow({ userAddress: CAROL, side: "short", liquidationPx: 1_020 }),
  liquidationRow({ userAddress: DAVE, side: "short", liquidationPx: 1_030 }),
  liquidationRow({ userAddress: ERIN, side: "short", liquidationPx: 1_040 }),
  liquidationRow({ userAddress: FRANK, side: "short", liquidationPx: 1_050 }),
  liquidationRow({ userAddress: GRACE, side: "short", liquidationPx: 1_060 }),
  liquidationRow({ userAddress: HEIDI, side: "short", liquidationPx: 1_070 }),
  liquidationRow({ userAddress: IVY, side: "short", liquidationPx: 1_080 }),
];

const CARDS: WhalePosition[] = Array.from({ length: 10 }, (_, index) =>
  position({ userAddress: wallet(100 + index), notionalUsd: 10_000 - index * 100 }),
);

function coinSummary(overrides: Partial<WhaleCoinSummary> = {}): WhaleCoinSummary {
  return {
    coin: "ETH",
    fetchedAt: "2026-01-01T00:00:00.000Z",
    markPx: MARK,
    totals: {
      wallets: 5,
      positions: 8,
      long: { wallets: 3, positions: 5, notionalUsd: 1_500 },
      short: { wallets: 2, positions: 3, notionalUsd: 900 },
      missingLiquidationPx: 1,
    },
    ladderTruncated: { long: false, short: false },
    ladders: { long: LONG_ROWS, short: SHORT_ROWS },
    topPositions: CARDS,
    subject: null,
    ...overrides,
  };
}

describe("buildWhaleCoinView", () => {
  test("reports distinct wallets and positions from the aggregate, not the cards", () => {
    const view = buildWhaleCoinView(coinSummary());

    expect(view.race.wallets).toBe(5);
    expect(view.race.positions).toBe(8);
    expect(view.race.wallets).not.toBe(view.race.positions);
    expect(view.race.long).toEqual({ wallets: 3, positions: 5, notionalUsd: 1_500 });
    expect(view.race.short).toEqual({ wallets: 2, positions: 3, notionalUsd: 900 });
    expect(view.race.missingLiquidationPx).toBe(1);
    expect(view.cards).toHaveLength(10);
    expect(view.subject).toBeNull();
  });

  test("counts hidden cards against the wallet denominator, never below zero", () => {
    const sparse = coinSummary({
      topPositions: [position({ userAddress: ALICE, notionalUsd: 500 })],
    });
    const sparseView = buildWhaleCoinView(sparse);
    expect(sparseView.hiddenCards).toBe(4);
    expect(sparseView.moreLabel).toBe("+4 more");

    const crowded = buildWhaleCoinView(coinSummary());
    expect(crowded.cards.length).toBeGreaterThan(crowded.race.wallets);
    expect(crowded.hiddenCards).toBe(0);
    expect(crowded.moreLabel).toBeNull();
  });

  test("keeps the ten largest cards, ordered by notional", () => {
    const rows = Array.from({ length: 12 }, (_, index) =>
      position({ userAddress: wallet(200 + index), notionalUsd: 1_000 + index * 10 }),
    ).toSorted((left, right) => left.notionalUsd - right.notionalUsd);

    const view = buildWhaleCoinView(coinSummary({ topPositions: rows }));

    expect(view.cards).toHaveLength(10);
    const notionals = view.cards.map((card) => card.notionalUsd);
    expect(notionals).toEqual([
      1_110, 1_100, 1_090, 1_080, 1_070, 1_060, 1_050, 1_040, 1_030, 1_020,
    ]);
  });

  test("coalesces the long shelf and caps each side at six lines", () => {
    const view = buildWhaleCoinView(coinSummary());

    expect(view.ladder.long).toHaveLength(6);
    expect(view.ladder.short).toHaveLength(6);
    expect(view.ladder.truncated).toEqual({ long: true, short: true });
    expect(view.ladder.long.every((line) => line.side === "long")).toBe(true);
    expect(view.ladder.short.every((line) => line.side === "short")).toBe(true);

    const first = view.ladder.long[0];
    expect(new Set(first?.wallets)).toEqual(new Set([ALICE, BOB]));
    expect(first?.walletCount).toBe(2);
    expect(first?.notionalUsd).toBe(400);
    expect(first?.price).toBeCloseTo(990.3);
  });

  test("reports distance as a percentage of the mark", () => {
    const view = buildWhaleCoinView(
      coinSummary({ ladders: { long: [liquidationRow({ liquidationPx: 990 })], short: [] } }),
    );

    const line = view.ladder.long[0];
    expect(line?.price).toBe(990);
    expect(line?.distancePct).toBeCloseTo(1, 10);
  });

  test("orders at-risk lines by distance with monotonic cumulative notional", () => {
    const view = buildWhaleCoinView(coinSummary());

    expect(view.atRisk).toBe(view.ladder.atRisk);
    expect(view.atRisk).toHaveLength(12);

    const distances = view.atRisk.map((line) => line.distancePct);
    expect(distances.every((value, index) => index === 0 || value >= distances[index - 1])).toBe(
      true,
    );

    const cumulative = view.atRisk.map((line) => line.cumulativeNotionalUsd);
    expect(cumulative.every((value, index) => index === 0 || value >= cumulative[index - 1])).toBe(
      true,
    );
    expect(cumulative.at(-1)).toBe(view.atRisk.reduce((sum, line) => sum + line.notionalUsd, 0));
    expect(cumulative.at(-1)).toBe(1_650);
  });

  test("excludes the subject from cohorts and pins its nearest level", () => {
    const subjectRow = liquidationRow({
      userAddress: ALICE,
      liquidationPx: 995,
      notionalUsd: 700,
      distancePct: 0.5,
    });
    const subject: WhaleSubjectRank = {
      rank: 1,
      side: "long",
      walletCount: 3,
      notionalUsd: 700,
      sharePct: 46.67,
    };
    const summary = coinSummary({
      ladders: { long: [subjectRow, ...LONG_ROWS], short: SHORT_ROWS },
      subject,
    });

    const view = buildWhaleCoinView(summary, ALICE.toUpperCase());

    expect(view.subject).toEqual(subject);
    expect(view.ladder.subject).toEqual({
      side: "long",
      price: 995,
      distancePct: 0.5,
      notionalUsd: 700,
      walletCount: 1,
      wallets: [ALICE],
    });
    expect(
      view.ladder.long.every((line) =>
        line.wallets.every((lineWallet) => lineWallet.toLowerCase() !== ALICE),
      ),
    ).toBe(true);
    expect(
      view.ladder.atRisk.every((line) =>
        line.wallets.every((lineWallet) => lineWallet.toLowerCase() !== ALICE),
      ),
    ).toBe(true);
  });

  test("keeps the view deterministic without a usable mark", () => {
    const summary = coinSummary({ markPx: null });

    const first = buildWhaleCoinView(summary);
    const second = buildWhaleCoinView(summary);

    expect(first.ladder).toEqual(second.ladder);
    expect(first.ladder.long).toEqual([]);
    expect(first.ladder.short).toEqual([]);
    expect(first.ladder.atRisk).toEqual([]);
    expect(first.ladder.subject).toBeNull();
    expect(first.markPx).toBeNull();
    expect(first.race.wallets).toBe(5);
    expect(first.cards).toHaveLength(10);
  });

  test("reads an empty summary as zeroes, not a crash", () => {
    const view = buildWhaleCoinView(
      coinSummary({
        markPx: null,
        totals: {
          wallets: 0,
          positions: 0,
          long: { wallets: 0, positions: 0, notionalUsd: 0 },
          short: { wallets: 0, positions: 0, notionalUsd: 0 },
          missingLiquidationPx: 0,
        },
        ladders: { long: [], short: [] },
        topPositions: [],
      }),
    );

    expect(view.race).toEqual({
      wallets: 0,
      positions: 0,
      long: { wallets: 0, positions: 0, notionalUsd: 0 },
      short: { wallets: 0, positions: 0, notionalUsd: 0 },
      missingLiquidationPx: 0,
    });
    expect(view.cards).toEqual([]);
    expect(view.hiddenCards).toBe(0);
    expect(view.moreLabel).toBeNull();
    expect(view.ladder.long).toEqual([]);
    expect(view.ladder.atRisk).toEqual([]);
    expect(view.subject).toBeNull();
    expect(view.markPx).toBeNull();
  });
});

function installDocument(visibilityState: DocumentVisibilityState): void {
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { visibilityState },
  });
}

afterEach(() => {
  cleanup();
});

function renderSummaryHook(initial: UseWhaleCoinSummaryOptions) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  const rendered = renderHook((props: UseWhaleCoinSummaryOptions) => useWhaleCoinSummary(props), {
    initialProps: initial,
    wrapper,
  });
  return { ...rendered, client };
}

describe("useWhaleCoinSummary query stability", () => {
  test("uses one cache entry per coin and address while live marks move", async () => {
    const calls = stubFetch({ data: coinSummary() });
    const { rerender, result, client } = renderSummaryHook({
      coin: "ETH",
      address: "0xabc",
      markPx: 1_000,
    });

    await waitFor(() => {
      expect(result.current.summary).toBeDefined();
    });
    expect(calls).toHaveLength(1);
    expect(new URL(calls[0]?.url ?? "", "http://localhost").searchParams.get("markPx")).toBe(
      "1000",
    );

    rerender({ coin: "ETH", address: "0xabc", markPx: 1_001.5 });
    rerender({ coin: "ETH", address: "0xabc", markPx: 2_000 });

    expect(calls).toHaveLength(1);
    const entries = client.getQueryCache().findAll({ queryKey: ["whales", "coinSummary"] });
    expect(entries).toHaveLength(1);
    expect(entries[0]?.queryKey).toEqual(["whales", "coinSummary", "ETH", "0xabc"]);
  });

  test("reuses the derived view when only the latest mark changes", async () => {
    stubFetch({ data: coinSummary() });
    const { rerender, result } = renderSummaryHook({ coin: "ETH", markPx: 1_000 });

    await waitFor(() => {
      expect(result.current.summary).toBeDefined();
    });
    const firstRace = result.current.race;
    const firstLadder = result.current.ladder;

    rerender({ coin: "ETH", markPx: 5_000 });

    expect(result.current.race).toBe(firstRace);
    expect(result.current.ladder).toBe(firstLadder);
  });

  test("sends the latest mark when the stable key refetches", async () => {
    const calls = stubFetch({ data: coinSummary() });
    const { rerender, result, client } = renderSummaryHook({ coin: "ETH", markPx: 1_000 });

    await waitFor(() => {
      expect(result.current.summary).toBeDefined();
    });
    rerender({ coin: "ETH", markPx: 2_500 });
    await client.refetchQueries({ queryKey: ["whales", "coinSummary"] });

    expect(calls).toHaveLength(2);
    const refetched = new URL(calls[1]?.url ?? "", "http://localhost");
    expect(refetched.searchParams.get("markPx")).toBe("2500");
  });
});

describe("coinSummaryRefetchInterval", () => {
  test("polls only while the page is visible", () => {
    installDocument("visible");
    try {
      expect(coinSummaryRefetchInterval()).toBe(30_000);
      installDocument("hidden");
      expect(coinSummaryRefetchInterval()).toBe(false);
    } finally {
      restoreDomGlobals();
    }
  });
});
