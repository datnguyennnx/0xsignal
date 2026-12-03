/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { position } from "../../../test/fixtures";

import { buildWhaleRace, hiddenWhaleCount, moreWhalesLabel } from "./whale-race";

const ALICE = "0x00000000000000000000000000000000000000a1";
const BOB = "0x00000000000000000000000000000000000000b2";

describe("buildWhaleRace", () => {
  test("three positions from two wallets count as two whales", () => {
    const race = buildWhaleRace([
      position({ userAddress: ALICE, side: "buy", notionalUsd: 100 }),
      position({ userAddress: BOB, side: "sell", notionalUsd: 200 }),
      position({ userAddress: ALICE, side: "buy", notionalUsd: 50 }),
    ]);

    expect(race.wallets).toBe(2);
    expect(race.positions).toBe(3);
  });

  test("splits wallets, positions and notional by side", () => {
    const race = buildWhaleRace([
      position({ userAddress: ALICE, side: "buy", notionalUsd: 100 }),
      position({ userAddress: BOB, side: "sell", notionalUsd: 200 }),
      position({ userAddress: ALICE, side: "buy", notionalUsd: 50 }),
    ]);

    expect(race.long).toEqual({ wallets: 1, positions: 2, notionalUsd: 150 });
    expect(race.short).toEqual({ wallets: 1, positions: 1, notionalUsd: 200 });
  });

  test("an address on both sides is one whale but one wallet on each side", () => {
    const race = buildWhaleRace([
      position({ userAddress: ALICE, side: "buy" }),
      position({ userAddress: ALICE, side: "sell" }),
    ]);

    expect(race.wallets).toBe(1);
    expect(race.long.wallets).toBe(1);
    expect(race.short.wallets).toBe(1);
  });

  test("address casing does not split one wallet", () => {
    const race = buildWhaleRace([
      position({ userAddress: "0xAbC" }),
      position({ userAddress: "0xabc" }),
    ]);

    expect(race.wallets).toBe(1);
  });

  test("counts positions with no usable liquidation price", () => {
    const race = buildWhaleRace([
      position({ liquidationPx: undefined }),
      position({ liquidationPx: "0" }),
      position({ liquidationPx: "1500" }),
    ]);

    expect(race.missingLiquidationPx).toBe(2);
  });
});

describe("hidden whale labels", () => {
  test("counts only the cards beyond what is shown", () => {
    expect(hiddenWhaleCount(3, 8)).toBe(5);
    expect(hiddenWhaleCount(8, 8)).toBe(0);
    expect(hiddenWhaleCount(9, 8)).toBe(0);
  });

  test("hides the label when every card is visible", () => {
    expect(moreWhalesLabel(3, 8)).toBe("+5 more");
    expect(moreWhalesLabel(8, 8)).toBeNull();
  });
});
