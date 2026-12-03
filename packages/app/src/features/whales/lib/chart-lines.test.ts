/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import type { WhaleLiquidationSide } from "@0xsignal/shared";

import {
  buildCascadeRows,
  buildWhaleChartLines,
  raceHeaderLabels,
  signedDistancePct,
  type SubjectPin,
} from "./chart-lines";
import type { AtRiskLine, LadderLine, LiquidationLadder } from "./liquidation-ladder";
import { moreWhalesLabel, type WhaleRace } from "./whale-race";

const MARK = 1_000;
const ALICE = "0x00000000000000000000000000000000000000a1";
const BOB = "0x00000000000000000000000000000000000000b2";

function ladderLine(
  side: WhaleLiquidationSide,
  price: number,
  overrides: Partial<LadderLine> = {},
): LadderLine {
  return {
    side,
    price,
    distancePct: (Math.abs(price - MARK) / MARK) * 100,
    notionalUsd: 100,
    walletCount: 1,
    wallets: [ALICE],
    ...overrides,
  };
}

function atRisk(line: LadderLine, cumulativeNotionalUsd = 0): AtRiskLine {
  return { ...line, cumulativeNotionalUsd };
}

function ladder(long: LadderLine[], short: LadderLine[], subject: LadderLine | null = null) {
  return {
    long,
    short,
    atRisk: [],
    subject,
    truncated: { long: false, short: false },
  } satisfies LiquidationLadder;
}

function race(overrides: Partial<WhaleRace> = {}): WhaleRace {
  return {
    wallets: 3,
    positions: 7,
    long: { wallets: 2, positions: 4, notionalUsd: 8_400_000 },
    short: { wallets: 1, positions: 3, notionalUsd: 3_100_000 },
    missingLiquidationPx: 2,
    ...overrides,
  };
}

describe("buildWhaleChartLines", () => {
  test("gives every crowd level a stable id, a side title and a label", () => {
    const lines = buildWhaleChartLines({
      ladder: ladder(
        [ladderLine("long", 990, { distancePct: 1, walletCount: 3 })],
        [ladderLine("short", 1_010, { distancePct: 1, walletCount: 1 })],
      ),
      markPx: MARK,
    });

    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      id: "whale:long:990",
      price: 990,
      tone: "muted",
      emphasis: "crowd",
      axisLabelVisible: true,
    });
    expect(lines[0]?.title).toBe("3 whales · Long liq $990.00 · -1.00%");
    expect(lines[1]?.title).toContain("1 whale · Short liq");
    expect(lines[1]?.title).toContain("+1.00%");
  });

  test("keeps ids stable across calls", () => {
    const input = {
      ladder: ladder([ladderLine("long", 990), ladderLine("long", 980)], []),
      markPx: MARK,
    };

    expect(buildWhaleChartLines(input).map((line) => line.id)).toEqual(
      buildWhaleChartLines(input).map((line) => line.id),
    );
  });

  test("caps the total at twelve and draws the subject exactly once", () => {
    const longs = [990, 980, 970, 960, 950, 940].map((price) => ladderLine("long", price));
    const shorts = [1_010, 1_020, 1_030, 1_040, 1_050, 1_060].map((price) =>
      ladderLine("short", price),
    );

    const lines = buildWhaleChartLines({
      ladder: ladder(longs, shorts),
      markPx: MARK,
      subject: { side: "long", price: 995, notionalUsd: 700, address: ALICE },
    });

    expect(lines).toHaveLength(12);
    expect(lines.filter((line) => line.emphasis === "subject")).toHaveLength(1);
    expect(new Set(lines.map((line) => line.id)).size).toBe(lines.length);
    expect(new Set(lines.map((line) => line.price)).size).toBe(lines.length);
    expect(lines.at(-1)).toMatchObject({
      id: "whale:subject",
      tone: "accent",
      emphasis: "subject",
      dashed: true,
    });
  });

  test("drops a crowd duplicate and the duplicate price when the subject owns it", () => {
    const lines = buildWhaleChartLines({
      ladder: ladder(
        [ladderLine("long", 995), ladderLine("long", 995), ladderLine("long", 990)],
        [],
      ),
      markPx: MARK,
      subject: { side: "long", price: 995, address: ALICE },
    });

    expect(lines.map((line) => line.price)).toEqual([990, 995]);
    expect(lines.filter((line) => line.price === 995)).toHaveLength(1);
    expect(lines.find((line) => line.price === 995)?.emphasis).toBe("subject");
  });

  test("draws nothing without a usable mark", () => {
    expect(
      buildWhaleChartLines({
        ladder: ladder([ladderLine("long", 990)], []),
        markPx: null,
        subject: { side: "long", price: 995 },
      }),
    ).toEqual([]);
  });
});

describe("signedDistancePct", () => {
  test("puts a long below the mark and a short above it", () => {
    expect(signedDistancePct("long", 2.4)).toBeCloseTo(-2.4);
    expect(signedDistancePct("short", 2.4)).toBeCloseTo(2.4);
  });
});

describe("raceHeaderLabels", () => {
  test("counts wallets, not positions, and carries the position subline", () => {
    const labels = raceHeaderLabels(race(), 1);

    expect(labels.whales).toBe("3 whales");
    expect(labels.positions).toBe("7 positions");
    expect(labels.split).toBe("$8.4M long / $3.1M short");
    expect(labels.more).toBe("+2 more");
    expect(labels.coverage).toBe("2 positions have no liq price");
  });

  test("uses singular labels and hides a complete window", () => {
    const labels = raceHeaderLabels(
      race({
        wallets: 1,
        positions: 1,
        long: { wallets: 1, positions: 1, notionalUsd: 0 },
        short: { wallets: 0, positions: 0, notionalUsd: 0 },
        missingLiquidationPx: 1,
      }),
      1,
    );

    expect(labels.whales).toBe("1 whale");
    expect(labels.positions).toBe("1 position");
    expect(labels.more).toBeNull();
    expect(labels.coverage).toBe("1 position has no liq price");
  });

  test("uses the same +N value the S7 view exposes", () => {
    expect(raceHeaderLabels(race(), 4).more).toBe(moreWhalesLabel(4, race().wallets));
  });
});

describe("buildCascadeRows", () => {
  test("sorts by distance, signs each side and recomputes the shown cumulative", () => {
    const rows = buildCascadeRows({
      atRisk: [
        atRisk(ladderLine("short", 1_010, { notionalUsd: 300, distancePct: 1 }), 999),
        atRisk(ladderLine("long", 980, { notionalUsd: 200, distancePct: 2 }), 999),
        atRisk(ladderLine("long", 990, { notionalUsd: 100, distancePct: 1 }), 999),
      ],
      markPx: MARK,
    });

    expect(rows.map((row) => row.liquidationLabel)).toEqual(["$990.00", "$1,010.0", "$980.00"]);
    expect(rows.map((row) => row.distanceLabel)).toEqual(["-1.00%", "+1.00%", "-2.00%"]);
    expect(rows.map((row) => row.cumulativeLabel)).toEqual(["$100.00", "$400.00", "$600.00"]);
  });

  test("inserts the subject by distance, highlights it and includes its notional", () => {
    const subject: SubjectPin = {
      side: "long",
      price: 995,
      notionalUsd: 700,
      address: ALICE,
    };
    const rows = buildCascadeRows({
      atRisk: [atRisk(ladderLine("short", 1_010, { notionalUsd: 100, distancePct: 1 }))],
      markPx: MARK,
      subject,
    });

    expect(rows[0]).toMatchObject({
      side: "long",
      isSubject: true,
      walletLabel: "0x0000…00a1",
      distanceLabel: "-0.50%",
      notionalLabel: "$700.00",
    });
    expect(rows.filter((row) => row.isSubject)).toHaveLength(1);
    expect(rows.at(-1)?.cumulativeLabel).toBe("$800.00");
  });

  test("drops a duplicate at-risk level", () => {
    const line = atRisk(ladderLine("long", 990));
    const rows = buildCascadeRows({ atRisk: [line, line], markPx: MARK });

    expect(rows).toHaveLength(1);
  });

  test("hides the subject when the mark is unusable", () => {
    const rows = buildCascadeRows({
      atRisk: [],
      markPx: null,
      subject: { side: "long", price: 995 },
    });

    expect(rows).toEqual([]);
  });

  test("marks a crowd cohort that already holds the subject instead of duplicating it", () => {
    const rows = buildCascadeRows({
      atRisk: [atRisk(ladderLine("long", 995, { walletCount: 2, wallets: [BOB, ALICE] }))],
      markPx: MARK,
      subject: { side: "long", price: 995, notionalUsd: 700, address: ALICE },
      subjectAddress: ALICE,
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]?.isSubject).toBe(true);
    expect(rows[0]?.walletLabel).toBe("0x0000…00b2 +1");
    expect(rows[0]?.notionalLabel).toBe("$100.00");
  });
});
