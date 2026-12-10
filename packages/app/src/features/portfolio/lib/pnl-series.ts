import type { PortfolioResponse } from "@0xsignal/shared";

import { formatMonthDay } from "@/core/utils/formatters";
import { toAsyncState, type AsyncState } from "@/lib/async-state";

import { PERPS_PERIOD, periodSlot, type PortfolioPeriod } from "../utils/constants";

export type ChartView = "account-value" | "pnl" | "perps-pnl";

export type PnlSeries = [number, number][] | null;

const MS_PER_SECOND = 1000;
const SECONDS_CEILING_MS = 1e12;

export function toMs(ts: number): number {
  return ts > SECONDS_CEILING_MS ? ts : ts * MS_PER_SECOND;
}

export function formatDayTick(ts: number): string {
  return formatMonthDay(toMs(ts));
}

export function pnlValues(
  portfolio: PortfolioResponse | undefined,
  chartView: ChartView,
  timePeriod: PortfolioPeriod,
): PnlSeries {
  if (portfolio === undefined) return null;
  const periodKey = chartView === "perps-pnl" ? PERPS_PERIOD[timePeriod] : timePeriod;
  const entry = portfolio[periodSlot(periodKey)];
  if (entry === undefined) return null;
  const period = entry[1];
  const rawData: [number, string][] =
    chartView === "account-value" ? period.accountValueHistory : period.pnlHistory;
  const result: [number, number][] = [];
  for (let i = 0; i < rawData.length; i++) {
    const ts = rawData[i][0];
    const val = Number(rawData[i][1]);
    if (ts > 0 && Number.isFinite(val)) result.push([ts, val]);
  }
  return result.length > 0 ? result : null;
}

export interface PortfolioPanelInput {
  readonly hasWallet: boolean;
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly data: PortfolioResponse | undefined;
  readonly values: PnlSeries;
}

export function toPortfolioPanelState(input: PortfolioPanelInput): AsyncState<PortfolioResponse> {
  if (!input.hasWallet) return { status: "empty", reason: "first-use" };
  return toAsyncState({
    isPending: input.isPending,
    isError: input.isError,
    data: input.data,
    isEmpty: () => input.values === null,
  });
}
