/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import type { WhaleSubjectRank } from "@0xsignal/shared";

import { position } from "../../../test/fixtures";

import {
  crowdState,
  dedupeWhalePositions,
  parsePx,
  selectWhalePositionsState,
  toWhaleCards,
  toWhaleRows,
} from "./coin-models";

const ALICE = "0x00000000000000000000000000000000000000a1";
const BOB = "0x00000000000000000000000000000000000000b2";
const CAROL = "0x00000000000000000000000000000000000000c3";

const subject: WhaleSubjectRank = {
  rank: 2,
  side: "long",
  walletCount: 2,
  notionalUsd: 300,
  sharePct: 60,
};

describe("parsePx", () => {
  test("parses a positive decimal", () => {
    expect(parsePx("123.45")).toBe(123.45);
  });

  test("rejects zero, negative and non-finite input", () => {
    expect(parsePx("0")).toBeNull();
    expect(parsePx("-1")).toBeNull();
    expect(parsePx("NaN")).toBeNull();
    expect(parsePx("Infinity")).toBeNull();
  });

  test("rejects an empty string or a missing value", () => {
    expect(parsePx("")).toBeNull();
    expect(parsePx(undefined)).toBeNull();
  });
});

describe("toWhaleRows", () => {
  test("sums a whale's positions and picks the heavier side", () => {
    const rows = toWhaleRows([
      position({ userAddress: ALICE, side: "buy", notionalUsd: 100 }),
      position({ userAddress: ALICE, side: "sell", notionalUsd: 250 }),
      position({ userAddress: BOB, side: "buy", notionalUsd: 400 }),
    ]);

    expect(rows).toEqual([
      { address: BOB, side: "long", notional: 400 },
      { address: ALICE, side: "short", notional: 350 },
    ]);
  });

  test("breaks a side tie with the whale's first position", () => {
    const rows = toWhaleRows([
      position({ userAddress: CAROL, side: "buy", notionalUsd: 100 }),
      position({ userAddress: CAROL, side: "sell", notionalUsd: 100 }),
    ]);

    expect(rows).toEqual([{ address: CAROL, side: "long", notional: 200 }]);
  });

  test("returns no rows for an empty input", () => {
    expect(toWhaleRows([])).toEqual([]);
  });
});

describe("toWhaleCards", () => {
  test("maps a minimal list and exposes the subject metadata", () => {
    const rows = toWhaleRows([
      position({ userAddress: ALICE, side: "buy", notionalUsd: 300 }),
      position({ userAddress: BOB, side: "buy", notionalUsd: 200 }),
    ]);

    expect(toWhaleCards(rows, ALICE.toUpperCase(), subject)).toEqual({
      whales: rows,
      subjectAddress: ALICE,
      subjectMeta: { rank: 2, total: 2, side: "long", sharePercent: 60 },
    });
  });

  test("appends a subject ranked outside the listed cards", () => {
    const rows = [
      position({ userAddress: ALICE, side: "buy", notionalUsd: 100 }),
      ...Array.from({ length: 10 }, (_, index) =>
        position({
          userAddress: `0x${String(index + 1).padStart(40, "0")}`,
          notionalUsd: 1_000 - index,
        }),
      ),
    ];

    const cards = toWhaleCards(toWhaleRows(rows), ALICE, null);

    expect(cards.whales).toHaveLength(11);
    expect(cards.whales.at(-1)?.address).toBe(ALICE);
    expect(cards.subjectAddress).toBe(ALICE);
    expect(cards.subjectMeta).toBeUndefined();
  });

  test("returns empty cards for an empty input without a subject", () => {
    expect(toWhaleCards([], null, null)).toEqual({
      whales: [],
      subjectAddress: undefined,
      subjectMeta: undefined,
    });
    expect(toWhaleCards([], ALICE, null)).toEqual({
      whales: [],
      subjectAddress: ALICE,
      subjectMeta: undefined,
    });
  });
});

describe("dedupeWhalePositions", () => {
  test("reuses the deduped rows for an unchanged pages snapshot", () => {
    const pages = [
      {
        positions: [
          position({ userAddress: ALICE, coin: "ETH" }),
          position({ userAddress: ALICE, coin: "ETH" }),
          position({ userAddress: BOB, coin: "ETH" }),
        ],
      },
    ];

    const first = dedupeWhalePositions(pages);

    expect(first).toHaveLength(2);
    expect(dedupeWhalePositions(pages)).toBe(first);
    expect(dedupeWhalePositions(undefined)).toBe(dedupeWhalePositions(undefined));
  });

  test("keeps row identity when only fetch flags change", () => {
    const pages = [{ positions: [position({ userAddress: ALICE })] }];
    const first = selectWhalePositionsState({
      data: pages,
      isLoading: false,
      isFetchingNextPage: false,
      isError: false,
      hasActiveFilters: false,
    });
    const second = selectWhalePositionsState({
      data: pages,
      isLoading: false,
      isFetchingNextPage: true,
      isError: false,
      hasActiveFilters: false,
    });

    if (first.status !== "ready" || second.status !== "ready") {
      throw new Error("expected ready states");
    }
    expect(second.data).toBe(first.data);
    expect(second.stale).toBe(true);
  });
});

describe("crowdState", () => {
  const row = position({ userAddress: ALICE });

  test("is ready for the subject before the crowd query settles", () => {
    expect(
      crowdState({
        coin: "ETH",
        rows: [row],
        hasSubject: true,
        hasData: false,
        isPending: true,
        isError: false,
      }),
    ).toEqual({ status: "ready", data: [row], stale: false });
  });

  test("is idle without a coin and loading while the first page is pending", () => {
    expect(
      crowdState({
        coin: "",
        rows: [],
        hasSubject: false,
        hasData: false,
        isPending: true,
        isError: false,
      }),
    ).toEqual({ status: "idle" });
    expect(
      crowdState({
        coin: "ETH",
        rows: [],
        hasSubject: false,
        hasData: false,
        isPending: true,
        isError: false,
      }),
    ).toEqual({ status: "loading" });
  });

  test("distinguishes an empty first page from a settled error", () => {
    expect(
      crowdState({
        coin: "ETH",
        rows: [],
        hasSubject: false,
        hasData: true,
        isPending: false,
        isError: false,
      }),
    ).toEqual({ status: "empty", reason: "first-use", stale: false });
    expect(
      crowdState({
        coin: "ETH",
        rows: [],
        hasSubject: false,
        hasData: false,
        isPending: false,
        isError: true,
      }),
    ).toMatchObject({ status: "error" });
  });
});
