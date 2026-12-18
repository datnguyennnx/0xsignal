import { useCallback, useEffect, useMemo, useRef } from "react";
import type {
  ClearinghouseState,
  PortfolioResponse,
  SpotClearinghouseState,
  UserVaultEquity,
} from "@0xsignal/shared";

import {
  queryLoading,
  useClearinghouseState,
  useSpotClearinghouseState,
} from "@/features/trade/hooks/use-user-data";
import { useOwnAddress } from "@/hooks/use-effective-address";

import type { PortfolioPeriod } from "../utils/constants";
import {
  anyQueryFlag,
  deriveSummaryPeriod,
  deriveSummaryPerps,
  deriveSummarySpot,
  deriveSummaryVaults,
  selectPortfolioSummaryState,
} from "../utils/summary-derivations";
import {
  usePortfolio,
  useUserVaultEquities,
  useWhaleClearinghouseState,
  useWhalePortfolio,
  useWhaleSpotClearinghouseState,
  useWhaleVaultEquities,
} from "./use-portfolio-data";

interface SummaryQuery<T> {
  readonly data: T | undefined;
  readonly isLoading: boolean;
  readonly isPending?: boolean | undefined;
  readonly fetchStatus?: string | undefined;
  readonly isError: boolean;
  readonly refetch: () => Promise<unknown>;
}

function useSummary(
  portfolioQuery: SummaryQuery<PortfolioResponse>,
  clearinghouseQuery: SummaryQuery<ClearinghouseState>,
  spotQuery: SummaryQuery<SpotClearinghouseState>,
  vaultQuery: SummaryQuery<UserVaultEquity[]>,
  selectedPeriod: PortfolioPeriod,
) {
  const portfolio = portfolioQuery.data;
  const clearinghouseData = clearinghouseQuery.data;
  const spotData = spotQuery.data;
  const vaultData = vaultQuery.data;
  const portfolioLoading = queryLoading(portfolioQuery);
  const clearinghouseLoading = queryLoading(clearinghouseQuery);
  const spotLoading = queryLoading(spotQuery);
  const vaultLoading = queryLoading(vaultQuery);
  const portfolioError = portfolioQuery.isError;
  const clearinghouseError = clearinghouseQuery.isError;
  const spotError = spotQuery.isError;
  const vaultError = vaultQuery.isError;
  const refetchFnsRef = useRef({
    portfolio: portfolioQuery.refetch,
    clearinghouse: clearinghouseQuery.refetch,
    spot: spotQuery.refetch,
    vault: vaultQuery.refetch,
  });
  useEffect(() => {
    refetchFnsRef.current = {
      portfolio: portfolioQuery.refetch,
      clearinghouse: clearinghouseQuery.refetch,
      spot: spotQuery.refetch,
      vault: vaultQuery.refetch,
    };
  });

  const period = useMemo(
    () => deriveSummaryPeriod(portfolio, selectedPeriod),
    [portfolio, selectedPeriod],
  );
  const isLoading = useMemo(
    () => anyQueryFlag([portfolioLoading, clearinghouseLoading, spotLoading, vaultLoading]),
    [portfolioLoading, clearinghouseLoading, spotLoading, vaultLoading],
  );
  const isError = useMemo(
    () => anyQueryFlag([portfolioError, clearinghouseError, spotError, vaultError]),
    [portfolioError, clearinghouseError, spotError, vaultError],
  );
  const perps = useMemo(
    () => deriveSummaryPerps(clearinghouseData, period),
    [clearinghouseData, period],
  );
  const spot = useMemo(() => deriveSummarySpot(spotData), [spotData]);
  const vaults = useMemo(() => deriveSummaryVaults(vaultData), [vaultData]);
  const retryAll = useCallback(() => {
    const refetch = refetchFnsRef.current;
    void refetch.portfolio();
    void refetch.clearinghouse();
    void refetch.spot();
    void refetch.vault();
  }, []);

  return useMemo(
    () => ({ portfolio, isLoading, isError, retryAll, perps, spot, vaults }),
    [portfolio, isLoading, isError, retryAll, perps, spot, vaults],
  );
}

function useOwnSummary(selectedPeriod: PortfolioPeriod, enabled: boolean) {
  return useSummary(
    usePortfolio(enabled),
    useClearinghouseState(enabled),
    useSpotClearinghouseState(enabled),
    useUserVaultEquities(enabled),
    selectedPeriod,
  );
}

function useWhaleSummary(address: string | undefined, selectedPeriod: PortfolioPeriod) {
  return useSummary(
    useWhalePortfolio(address),
    useWhaleClearinghouseState(address),
    useWhaleSpotClearinghouseState(address),
    useWhaleVaultEquities(address),
    selectedPeriod,
  );
}

/**
 * Own and read-only summary data. Both quartets stay mounted so hook order is
 * stable; the inactive one is gated off so its queries never start. Only the
 * shown quartet's `retryAll` is called, so a retry never refetches the idle pair.
 */
export function usePortfolioSummaryData(
  readOnlyAddress: string | undefined,
  selectedPeriod: PortfolioPeriod,
) {
  const isOwn = readOnlyAddress === undefined;
  const ownAddress = useOwnAddress();

  const ownSummary = useOwnSummary(selectedPeriod, isOwn);
  const whaleSummary = useWhaleSummary(isOwn ? undefined : readOnlyAddress, selectedPeriod);
  const summary = isOwn ? ownSummary : whaleSummary;

  const needsWallet = isOwn && ownAddress === undefined;
  const state = selectPortfolioSummaryState({
    isOwn,
    ownAddress,
    isLoading: summary.isLoading,
    isError: summary.isError,
    portfolio: summary.portfolio,
  });

  return { ownAddress, ...summary, needsWallet, state };
}
