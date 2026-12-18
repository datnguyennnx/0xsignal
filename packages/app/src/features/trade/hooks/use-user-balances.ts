import { useCallback, useMemo } from "react";
import type { ClearinghouseState, SpotClearinghouseState } from "@0xsignal/shared";
import { isQuoteAsset } from "@/core/utils/instrument";
import { toAsyncState, type AsyncState } from "@/lib/async-state";
import { queryLoading, useClearinghouseState, useSpotClearinghouseState } from "./use-user-data";
import {
  useWhaleClearinghouseState,
  useWhaleSpotClearinghouseState,
} from "@/features/portfolio/hooks/use-portfolio-data";

export interface UserBalances {
  positions: Array<{
    position: {
      coin: string;
      positionValue: string;
      unrealizedPnl: string;
      returnOnEquity: string;
      szi: string;
      entryPx: string;
      liquidationPx: string | null;
      marginUsed: string;
      cumFunding: { sinceOpen: string };
      leverage?: { type: "cross" | "isolated"; value?: number };
    };
  }>;
  marginSummary:
    | {
        accountValue: string;
        totalNtlPos: string;
        totalRawUsd: string;
        totalMarginUsed: string;
      }
    | undefined;
  usdcTotalBalance: number;
  usdcAvailableBalance: number;
  totalUnrealizedPnl: number;
  effectiveAccountTotal: number;
  effectiveAvailableBalance: number;
  balanceCount: number;
  positionsCount: number;
  isChLoading: boolean;
}

export type UserBalancesView = UserBalances & {
  state: AsyncState<ClearinghouseState>;
  isError: boolean;
  refetch: () => void;
};

interface ClearinghouseQueryLike {
  readonly data: ClearinghouseState | undefined;
  readonly fetchStatus: string;
  readonly isFetched: boolean;
  readonly isFetching: boolean;
  readonly isError: boolean;
  readonly error: unknown;
  readonly refetch: () => unknown;
}

function useBalanceState(query: ClearinghouseQueryLike) {
  const { data: chData } = query;
  const isChLoading = queryLoading(query);
  const state = useMemo<AsyncState<ClearinghouseState>>(() => {
    if (chData === undefined && query.fetchStatus === "idle" && !query.isFetched) {
      return { status: "empty", reason: "first-use" };
    }
    return toAsyncState({
      isPending: isChLoading,
      isFetching: query.isFetching,
      isError: query.isError,
      error: query.error,
      data: chData,
    });
  }, [
    chData,
    query.fetchStatus,
    query.isFetched,
    query.isFetching,
    query.isError,
    query.error,
    isChLoading,
  ]);
  return { chData, isChLoading, state, refetch: query.refetch, isError: query.isError };
}

function useBalancesView(
  chQuery: ClearinghouseQueryLike,
  spotData: SpotClearinghouseState | undefined,
): UserBalancesView {
  const { chData, isChLoading, state, refetch, isError } = useBalanceState(chQuery);
  const balances = useMemo(
    () => buildUserBalances(chData, spotData, isChLoading),
    [chData, spotData, isChLoading],
  );
  const refetchBalances = useCallback(() => {
    void refetch();
  }, [refetch]);
  return useMemo(
    () => ({ ...balances, state, isError, refetch: refetchBalances }),
    [balances, state, isError, refetchBalances],
  );
}

export function useUserBalances(enabled: boolean = true): UserBalancesView {
  const chQuery = useClearinghouseState(enabled);
  const { data: spotData } = useSpotClearinghouseState(enabled);
  return useBalancesView(chQuery, spotData);
}

/** Read-only balance view for a third party, fed only by the public readers. */
export function useWhaleBalances(address?: string): UserBalancesView {
  const chQuery = useWhaleClearinghouseState(address);
  const { data: spotData } = useWhaleSpotClearinghouseState(address);
  return useBalancesView(chQuery, spotData);
}

function buildUserBalances(
  chData: ClearinghouseState | undefined,
  spotData: SpotClearinghouseState | undefined,
  isChLoading: boolean,
): UserBalances {
  const positions = chData?.assetPositions;
  const marginSummary = chData?.marginSummary;
  const withdrawable = chData?.withdrawable;

  const spotUsdc = spotData?.balances?.find((b) => isQuoteAsset(b.coin));
  const spotUsdcTotal = spotUsdc ? Number(spotUsdc.total) : null;
  const spotUsdcHold = spotUsdc ? Number(spotUsdc.hold) : null;

  const usdcTotalBalance = spotUsdcTotal ?? Number(marginSummary?.totalRawUsd ?? 0);
  const usdcAvailableBalance =
    spotUsdcTotal !== null && spotUsdcHold !== null
      ? spotUsdcTotal - spotUsdcHold
      : Number(withdrawable ?? usdcTotalBalance);

  const accountValue = marginSummary ? Number(marginSummary.accountValue) : 0;
  const effectiveAccountTotal = accountValue > 0 ? accountValue : usdcTotalBalance;
  const perpsWithdrawable = Number(withdrawable ?? 0);
  const effectiveAvailableBalance = accountValue > 0 ? perpsWithdrawable : usdcAvailableBalance;

  const totalUnrealizedPnl = (positions ?? []).reduce(
    (sum, p) => sum + Number(p.position.unrealizedPnl),
    0,
  );

  const balanceCount = marginSummary ? 2 + (positions?.length ?? 0) : 0;
  const positionsCount = positions?.length ?? 0;

  return {
    positions: positions ?? [],
    marginSummary,
    usdcTotalBalance,
    usdcAvailableBalance,
    totalUnrealizedPnl,
    effectiveAccountTotal,
    effectiveAvailableBalance,
    balanceCount,
    positionsCount,
    isChLoading,
  };
}
