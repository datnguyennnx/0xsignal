/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { position } from "../../../test/fixtures";

import { buildLiquidationLadder } from "./liquidation-ladder";

const MARK = 1_000;
const ALICE = "0x00000000000000000000000000000000000000a1";
const BOB = "0x00000000000000000000000000000000000000b2";
const CAROL = "0x00000000000000000000000000000000000000c3";

describe("buildLiquidationLadder", () => {
  test("excludes positions whose liquidation sits on the wrong side of the mark", () => {
    const ladder = buildLiquidationLadder({
      rows: [
        position({ side: "buy", liquidationPx: "1100" }),
        position({ side: "sell", liquidationPx: "900" }),
        position({ side: "buy", liquidationPx: "1000" }),
        position({ side: "sell", liquidationPx: "1000" }),
        position({ side: "buy", liquidationPx: undefined }),
      ],
      markPx: MARK,
    });

    expect(ladder.long).toEqual([]);
    expect(ladder.short).toEqual([]);
    expect(ladder.atRisk).toEqual([]);
    expect(ladder.truncated).toEqual({ long: false, short: false });
  });

  test("orders each side by absolute distance from the mark", () => {
    const ladder = buildLiquidationLadder({
      rows: [
        position({ side: "buy", liquidationPx: "950" }),
        position({ side: "sell", liquidationPx: "1050" }),
        position({ side: "buy", liquidationPx: "990" }),
        position({ side: "sell", liquidationPx: "1010" }),
      ],
      markPx: MARK,
    });

    expect(ladder.long.map((line) => line.price)).toEqual([990, 950]);
    expect(ladder.short.map((line) => line.price)).toEqual([1_010, 1_050]);
    expect(ladder.long[0]?.distancePct).toBeCloseTo(1);
    expect(ladder.short[0]?.distancePct).toBeCloseTo(1);
  });

  test("collapses exact-price rows into one cohort with distinct wallets", () => {
    const ladder = buildLiquidationLadder({
      rows: [
        position({ userAddress: ALICE, side: "buy", liquidationPx: "990", notionalUsd: 100 }),
        position({ userAddress: BOB, side: "buy", liquidationPx: "990", notionalUsd: 300 }),
      ],
      markPx: MARK,
    });

    expect(ladder.long).toHaveLength(1);
    expect(ladder.long[0]).toEqual({
      side: "long",
      price: 990,
      distancePct: 1,
      notionalUsd: 400,
      walletCount: 2,
      wallets: [ALICE, BOB],
    });
  });

  test("coalesces same-side levels within 0.15% of the mark", () => {
    const ladder = buildLiquidationLadder({
      rows: [
        position({ userAddress: ALICE, side: "buy", liquidationPx: "990", notionalUsd: 100 }),
        position({ userAddress: BOB, side: "buy", liquidationPx: "991.2", notionalUsd: 300 }),
        position({ userAddress: CAROL, side: "buy", liquidationPx: "985", notionalUsd: 50 }),
      ],
      markPx: MARK,
    });

    expect(ladder.long).toHaveLength(2);
    expect(ladder.long[0]?.price).toBeCloseTo(990.9);
    expect(ladder.long[0]?.notionalUsd).toBe(400);
    expect(ladder.long[0]?.walletCount).toBe(2);
    expect(new Set(ladder.long[0]?.wallets ?? [])).toEqual(new Set([ALICE, BOB]));
    expect(ladder.long[1]?.price).toBe(985);
  });

  test("applies the cap after coalescing, not before", () => {
    const ladder = buildLiquidationLadder({
      rows: [990, 990.5, 985, 980, 975, 970, 965].map((liquidationPx) =>
        position({ side: "buy", liquidationPx: String(liquidationPx) }),
      ),
      markPx: MARK,
    });

    expect(ladder.long).toHaveLength(6);
    expect(ladder.truncated.long).toBe(false);
  });

  test("caps each side after coalescing and reports truncation", () => {
    const ladder = buildLiquidationLadder({
      rows: [980, 978, 976, 974, 972, 970, 968, 966].map((liquidationPx) =>
        position({ side: "buy", liquidationPx: String(liquidationPx) }),
      ),
      markPx: MARK,
    });

    expect(ladder.long.map((line) => line.price)).toEqual([980, 978, 976, 974, 972, 970]);
    expect(ladder.truncated.long).toBe(true);
    expect(ladder.truncated.short).toBe(false);
  });

  test("honours per-side caps independently", () => {
    const ladder = buildLiquidationLadder({
      rows: [
        ...[985, 975, 965].map((liquidationPx) =>
          position({ side: "buy", liquidationPx: String(liquidationPx) }),
        ),
        ...[1_015, 1_025].map((liquidationPx) =>
          position({ side: "sell", liquidationPx: String(liquidationPx) }),
        ),
      ],
      markPx: MARK,
      perSide: { long: 2, short: 1 },
    });

    expect(ladder.long).toHaveLength(2);
    expect(ladder.short).toHaveLength(1);
    expect(ladder.truncated).toEqual({ long: true, short: true });
  });

  test("cumulative notional follows the cross-side at-risk ordering", () => {
    const ladder = buildLiquidationLadder({
      rows: [
        position({ side: "buy", liquidationPx: "990", notionalUsd: 100 }),
        position({ side: "sell", liquidationPx: "1010", notionalUsd: 200 }),
        position({ side: "buy", liquidationPx: "950", notionalUsd: 300 }),
        position({ side: "sell", liquidationPx: "1050", notionalUsd: 400 }),
      ],
      markPx: MARK,
    });

    const cumulative = ladder.atRisk.map((line) => line.cumulativeNotionalUsd);
    expect(cumulative).toEqual([100, 300, 600, 1_000]);
    expect(cumulative.every((value, index) => index === 0 || value >= cumulative[index - 1])).toBe(
      true,
    );
  });

  test("excludes the subject from cohorts and pins its line outside the caps", () => {
    const ladder = buildLiquidationLadder({
      rows: [
        position({ userAddress: ALICE, side: "buy", liquidationPx: "995", notionalUsd: 700 }),
        ...[990, 985, 980, 975, 970, 965, 960].map((liquidationPx, index) =>
          position({
            userAddress: `0x00000000000000000000000000000000000000${index + 10}`,
            side: "buy",
            liquidationPx: String(liquidationPx),
            notionalUsd: 100,
          }),
        ),
      ],
      markPx: MARK,
      maxLines: 2,
      subjectAddress: ALICE.toUpperCase(),
    });

    expect(ladder.subject).toEqual({
      side: "long",
      price: 995,
      distancePct: 0.5,
      notionalUsd: 700,
      walletCount: 1,
      wallets: [ALICE],
    });
    expect(ladder.long.map((line) => line.price)).toEqual([990, 985]);
    expect(ladder.long.every((line) => !line.wallets.includes(ALICE))).toBe(true);
    expect(ladder.atRisk.every((line) => !line.wallets.includes(ALICE))).toBe(true);
  });

  test("returns an empty ladder without a usable mark", () => {
    for (const markPx of [null, 0]) {
      const ladder = buildLiquidationLadder({
        rows: [position({ side: "buy", liquidationPx: "990" })],
        markPx,
      });

      expect(ladder).toEqual({
        long: [],
        short: [],
        atRisk: [],
        subject: null,
        truncated: { long: false, short: false },
      });
    }
  });
});
