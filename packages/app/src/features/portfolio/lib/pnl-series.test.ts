/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import type { PortfolioPeriod as PortfolioPeriodData, PortfolioResponse } from "@0xsignal/shared";

import { formatDayTick, pnlValues, toMs, toPortfolioPanelState } from "./pnl-series";

const T0 = 1_700_000_000_000;
const T1 = 1_700_000_100_000;
const DAY_MS = Date.UTC(2024, 0, 15, 12);

function period(
  accountValueHistory: [number, string][],
  pnlHistory: [number, string][],
): PortfolioPeriodData {
  return { accountValueHistory, pnlHistory, vlm: "0" };
}

function portfolioWhere(
  month: PortfolioPeriodData,
  perpMonth: PortfolioPeriodData = period([], []),
): PortfolioResponse {
  const blank = period([], []);
  return [
    ["day", blank],
    ["week", blank],
    ["month", month],
    ["allTime", blank],
    ["perpDay", blank],
    ["perpWeek", blank],
    ["perpMonth", perpMonth],
    ["perpAllTime", blank],
  ];
}

describe("toMs", () => {
  test("scales epoch seconds to milliseconds", () => {
    expect(toMs(T0 / 1000)).toBe(T0);
  });

  test("passes milliseconds through untouched", () => {
    expect(toMs(T0)).toBe(T0);
    expect(toMs(1e12 + 1)).toBe(1e12 + 1);
  });
});

describe("formatDayTick", () => {
  test("labels seconds and milliseconds with the same month and day", () => {
    expect(formatDayTick(DAY_MS / 1000)).toBe("Jan 15");
    expect(formatDayTick(DAY_MS)).toBe("Jan 15");
  });
});

describe("pnlValues", () => {
  test("is null without a portfolio", () => {
    expect(pnlValues(undefined, "pnl", "month")).toBeNull();
  });

  test("is null when the selected period has no history", () => {
    expect(pnlValues(portfolioWhere(period([], [])), "pnl", "month")).toBeNull();
  });

  test("keeps a single point", () => {
    const single = portfolioWhere(period([[T0, "125.5"]], []));

    expect(pnlValues(single, "account-value", "month")).toEqual([[T0, 125.5]]);
  });

  test("keeps negative values and drops zero timestamps and non-finite values", () => {
    const history: [number, string][] = [
      [0, "10"],
      [T0, "-12.5"],
      [T1, "n/a"],
      [T1 + 1, "-3"],
    ];

    expect(pnlValues(portfolioWhere(period([], history)), "pnl", "month")).toEqual([
      [T0, -12.5],
      [T1 + 1, -3],
    ]);
  });

  test("reads the perp slot for the perps view", () => {
    const portfolio = portfolioWhere(period([], []), period([], [[T0, "-7"]]));

    expect(pnlValues(portfolio, "perps-pnl", "month")).toEqual([[T0, -7]]);
    expect(pnlValues(portfolio, "pnl", "month")).toBeNull();
  });
});

describe("toPortfolioPanelState", () => {
  const data = portfolioWhere(period([[T0, "10"]], [[T0, "1"]]));
  const values: [number, number][] = [[T0, 1]];

  test("without a wallet the panel is first-use empty even when the query has data", () => {
    expect(
      toPortfolioPanelState({
        hasWallet: false,
        isPending: false,
        isError: false,
        data,
        values,
      }),
    ).toEqual({ status: "empty", reason: "first-use" });
  });

  test("an error with cached data keeps the series on screen as stale", () => {
    expect(
      toPortfolioPanelState({ hasWallet: true, isPending: false, isError: true, data, values }),
    ).toEqual({ status: "ready", data, stale: true });
  });

  test("loading without data is loading", () => {
    expect(
      toPortfolioPanelState({
        hasWallet: true,
        isPending: true,
        isError: false,
        data: undefined,
        values: null,
      }),
    ).toEqual({ status: "loading" });
  });
});
