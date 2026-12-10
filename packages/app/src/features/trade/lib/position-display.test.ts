/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { derivePositionDisplay } from "./position-display";

const LONG = {
  szi: "10",
  entryPx: "24000",
  positionValue: "25000",
  unrealizedPnl: "1000",
  returnOnEquity: "0.1",
  liquidationPx: null,
  marginUsed: "1000",
};

const SHORT = {
  szi: "-10",
  entryPx: "25000",
  positionValue: "24000",
  unrealizedPnl: "1000",
  returnOnEquity: "0.2",
  liquidationPx: "30000",
  marginUsed: "1000",
};

const NO_MARK = { markPrice: { kind: "none" }, liquidation: "positive" } as const;

describe("derivePositionDisplay", () => {
  test("a long position carries side, size, notional and ROE", () => {
    const display = derivePositionDisplay(LONG, {
      markPrice: { kind: "notional" },
      liquidation: "positive",
    });

    expect(display.side).toBe("long");
    expect(display.signedSize).toBe(10);
    expect(display.absoluteSize).toBe(10);
    expect(display.entryPrice).toBe(24000);
    expect(display.notional).toBe(25000);
    expect(display.netValue).toBe(26000);
    expect(display.unrealizedPnl).toBe(1000);
    expect(display.roePercent).toBeCloseTo(10);
    expect(display.marginUsed).toBe(1000);
    expect(display.impliedMarkPrice).toBe(24100);
    expect(display.markPrice).toBe(2500);
  });

  test("a short position negates size and the implied mark", () => {
    const display = derivePositionDisplay(SHORT, {
      markPrice: { kind: "notional" },
      liquidation: "positive",
    });

    expect(display.side).toBe("short");
    expect(display.signedSize).toBe(-10);
    expect(display.absoluteSize).toBe(10);
    expect(display.notional).toBe(24000);
    expect(display.netValue).toBe(25000);
    expect(display.roePercent).toBeCloseTo(20);
    expect(display.impliedMarkPrice).toBe(24900);
    expect(display.markPrice).toBe(2400);
  });

  test("zero size resolves long and its notional mark is absent", () => {
    const display = derivePositionDisplay(
      { ...LONG, szi: "0", positionValue: "0", unrealizedPnl: "0", returnOnEquity: "0" },
      { markPrice: { kind: "notional" }, liquidation: "positive" },
    );

    expect(display.side).toBe("long");
    expect(display.signedSize).toBe(0);
    expect(display.absoluteSize).toBe(0);
    expect(display.impliedMarkPrice).toBe(24000);
    expect(display.markPrice).toBeNull();
  });

  test("a missing live mid falls back to the implied mark", () => {
    const undefinedMid = derivePositionDisplay(LONG, {
      markPrice: { kind: "live", liveMid: undefined },
      liquidation: "positive",
    });
    const nullMid = derivePositionDisplay(LONG, {
      markPrice: { kind: "live", liveMid: null },
      liquidation: "positive",
    });
    const liveMid = derivePositionDisplay(LONG, {
      markPrice: { kind: "live", liveMid: 30000 },
      liquidation: "positive",
    });

    expect(undefinedMid.markPrice).toBe(24100);
    expect(nullMid.markPrice).toBe(24100);
    expect(liveMid.markPrice).toBe(30000);
  });

  test("liquidation price follows the surface's presence policy", () => {
    const absent = derivePositionDisplay(LONG, NO_MARK);
    const zero = derivePositionDisplay({ ...LONG, liquidationPx: "0" }, NO_MARK);
    const present = derivePositionDisplay({ ...LONG, liquidationPx: "18000" }, NO_MARK);
    const negative = { ...LONG, liquidationPx: "-1" };
    const positivePolicy = derivePositionDisplay(negative, {
      markPrice: { kind: "none" },
      liquidation: "positive",
    });
    const nonZeroPolicy = derivePositionDisplay(negative, {
      markPrice: { kind: "none" },
      liquidation: "non-zero",
    });

    expect(absent.liquidationPrice).toBeNull();
    expect(zero.liquidationPrice).toBeNull();
    expect(present.liquidationPrice).toBe(18000);
    expect(positivePolicy.liquidationPrice).toBeNull();
    expect(nonZeroPolicy.liquidationPrice).toBe(-1);
  });

  test("a loss stays signed through PnL, net value, ROE and mark", () => {
    const display = derivePositionDisplay(
      { ...LONG, unrealizedPnl: "-500", returnOnEquity: "-0.05" },
      NO_MARK,
    );

    expect(display.unrealizedPnl).toBe(-500);
    expect(display.netValue).toBe(24500);
    expect(display.roePercent).toBeCloseTo(-5);
    expect(display.impliedMarkPrice).toBe(23950);
  });

  test("a gain adds to net value without changing notional", () => {
    const display = derivePositionDisplay(LONG, NO_MARK);

    expect(display.unrealizedPnl).toBe(1000);
    expect(display.notional).toBe(25000);
    expect(display.netValue).toBe(26000);
    expect(display.roePercent).toBeCloseTo(10);
  });
});
