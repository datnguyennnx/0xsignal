import type {
  ClearinghouseState,
  PortfolioPeriod as PortfolioPeriodData,
  PortfolioResponse,
  SpotClearinghouseState,
  UserVaultEquity,
} from "@0xsignal/shared";

import { QUOTE_ASSET } from "@/core/utils/hyperliquid";
import { toAsyncState, type AsyncState } from "@/lib/async-state";

import { findPeriodEntry, type PortfolioPeriod } from "./constants";
import { computeMaxDrawdown } from "./financial";

interface PortfolioSummaryPerps {
  readonly accountValue: number | null;
  readonly pnl: number | null;
  readonly volume: number | null;
  readonly maxDd: number | null;
}

interface PortfolioSummarySpot {
  readonly totalUsdc: number;
}

interface PortfolioSummaryVaults {
  readonly totalEquity: number;
}

/** Any pending/failed read keeps the whole summary in that state. */
export function anyQueryFlag(flags: readonly boolean[]): boolean {
  return flags.some(Boolean);
}

export function deriveSummaryPeriod(
  portfolio: PortfolioResponse | undefined,
  selectedPeriod: PortfolioPeriod,
): PortfolioPeriodData | null {
  if (!portfolio) return null;
  return findPeriodEntry(portfolio, selectedPeriod) ?? null;
}

export function deriveSummaryPerps(
  chData: ClearinghouseState | undefined,
  period: PortfolioPeriodData | null,
): PortfolioSummaryPerps {
  const lastAccountValue = period?.accountValueHistory?.at(-1);
  const portfolioAccountValue = lastAccountValue === undefined ? null : Number(lastAccountValue[1]);
  const marginSummary = chData?.marginSummary;
  const accountValue = marginSummary ? Number(marginSummary.accountValue) : portfolioAccountValue;
  const lastPnl = period?.pnlHistory?.at(-1);
  const pnl = lastPnl === undefined ? null : Number(lastPnl[1]);
  const volume = period?.vlm === undefined ? null : Number(period.vlm);
  const maxDd = period ? computeMaxDrawdown(period.accountValueHistory) : null;
  return { accountValue, pnl, volume, maxDd };
}

export function deriveSummarySpot(
  spotData: SpotClearinghouseState | undefined,
): PortfolioSummarySpot | null {
  if (!spotData?.balances) return null;
  const totalUsdc = spotData.balances.reduce(
    (sum, balance) => sum + (balance.coin === QUOTE_ASSET ? Number(balance.total) : 0),
    0,
  );
  return { totalUsdc };
}

export function deriveSummaryVaults(
  vaultData: UserVaultEquity[] | undefined,
): PortfolioSummaryVaults | null {
  if (!vaultData) return null;
  return { totalEquity: vaultData.reduce((sum, vault) => sum + Number(vault.equity), 0) };
}

export interface PortfolioSummaryGateInput {
  readonly isOwn: boolean;
  readonly ownAddress: string | undefined;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly portfolio: PortfolioResponse | undefined;
}

export interface WalletPanelStateInput<T> {
  readonly hasWallet: boolean;
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly data: T | undefined;
  readonly isEmpty?: (data: T) => boolean;
}

/**
 * A card with no wallet has no query to wait on, so it is first-use empty
 * rather than idle; with a wallet, the query state decides and idle still
 * reads as first-use because idle would keep the skeleton forever.
 */
export function selectWalletPanelState<T>({
  hasWallet,
  isPending,
  isError,
  data,
  isEmpty,
}: WalletPanelStateInput<T>): AsyncState<T> {
  if (!hasWallet) return { status: "empty", reason: "first-use" };
  const state = toAsyncState<T>({
    isPending,
    isError,
    data,
    ...(isEmpty === undefined ? {} : { isEmpty }),
  });
  return state.status === "idle" ? { status: "empty", reason: "first-use" } : state;
}

export function selectPortfolioSummaryState({
  isOwn,
  ownAddress,
  isLoading,
  isError,
  portfolio,
}: PortfolioSummaryGateInput): AsyncState<PortfolioResponse> {
  return selectWalletPanelState({
    hasWallet: !isOwn || ownAddress !== undefined,
    isPending: isLoading,
    isError,
    data: portfolio,
  });
}
