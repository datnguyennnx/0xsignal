import type { OpenOrder } from "@0xsignal/shared";
import { queryLoading, useOpenOrders } from "./use-user-data";
import { useUserBalances, useWhaleBalances, type UserBalancesView } from "./use-user-balances";
import { useIsSigningDisabled } from "@/hooks/use-effective-address";
import type { PositionRow } from "../components/positions-table";
import { useWhaleOpenOrders } from "@/features/portfolio/hooks/use-portfolio-data";

interface PositionBalances {
  positions: PositionRow[];
  balanceCount: number;
  positionsCount: number;
  isChLoading: boolean;
}

interface ClearinghouseQueryLike {
  isError: boolean;
  refetch: () => unknown;
}

interface WhaleClearinghouseQueryLike extends ClearinghouseQueryLike {
  data?: { assetPositions?: PositionRow[] } | undefined;
  isLoading: boolean;
}

interface OrdersQueryLike {
  data?: readonly unknown[] | undefined;
  isLoading: boolean;
  isPending?: boolean | undefined;
  fetchStatus?: string | undefined;
}

export interface PositionManagementSources {
  readOnly: boolean;
  ownBalances: PositionBalances;
  whaleBalances: PositionBalances;
  ownChState: ClearinghouseQueryLike;
  whaleState: WhaleClearinghouseQueryLike;
  ownOpenOrders: OrdersQueryLike;
  whaleOpenOrders: OrdersQueryLike;
}

export interface PositionTabCounts {
  balances: number | undefined;
  positions: number | undefined;
  openOrders: number | undefined;
}

export interface PositionManagementData {
  balanceCount: number;
  positions: PositionRow[];
  positionsCount: number;
  isChLoading: boolean;
  isChError: boolean;
  retryPositions: () => unknown;
  openOrdersCount: number;
  isOoLoading: boolean;
}

export interface PositionOpenOrdersQuery {
  readonly data: readonly OpenOrder[] | undefined;
  readonly isLoading: boolean;
  readonly isError: boolean;
  refetch: () => unknown;
}

export interface PositionManagementHookData extends PositionManagementData {
  readonly readOnly: boolean;
  readonly signingDisabled: boolean;
  readonly tabCounts: PositionTabCounts;
  readonly balances?: UserBalancesView | undefined;
  readonly openOrders?: PositionOpenOrdersQuery | undefined;
}

/** Read-only views read the whale queries; live views read the signed-in user's. */
export function selectPositionManagementData(
  sources: PositionManagementSources,
): PositionManagementData {
  const balances = sources.readOnly ? sources.whaleBalances : sources.ownBalances;
  const clearinghouse = sources.readOnly ? sources.whaleState : sources.ownChState;
  const openOrders = sources.readOnly ? sources.whaleOpenOrders : sources.ownOpenOrders;
  const positions = sources.readOnly
    ? (sources.whaleState.data?.assetPositions ?? [])
    : balances.positions;

  return {
    balanceCount: balances.balanceCount,
    positions,
    positionsCount: sources.readOnly ? positions.length : balances.positionsCount,
    isChLoading: sources.readOnly ? queryLoading(sources.whaleState) : balances.isChLoading,
    isChError: clearinghouse.isError,
    retryPositions: clearinghouse.refetch,
    openOrdersCount: openOrders.data?.length ?? 0,
    isOoLoading: queryLoading(openOrders),
  };
}

/** Tab badges stay blank until their source query settles. */
export function selectTabCounts(
  data: Pick<
    PositionManagementData,
    "balanceCount" | "positionsCount" | "openOrdersCount" | "isChLoading" | "isOoLoading"
  >,
): PositionTabCounts {
  return {
    balances: data.isChLoading ? undefined : data.balanceCount,
    positions: data.isChLoading ? undefined : data.positionsCount,
    openOrders: data.isOoLoading ? undefined : data.openOrdersCount,
  };
}

export function usePositionManagementData(readOnlyAddress?: string): PositionManagementHookData {
  const readOnly = readOnlyAddress !== undefined;
  const signingDisabled = useIsSigningDisabled() || readOnly;
  const ownBalances = useUserBalances(!readOnly);
  const whaleBalances = useWhaleBalances(readOnlyAddress);
  const ownOpenOrders = useOpenOrders(!readOnly);
  const whaleOpenOrders = useWhaleOpenOrders(readOnlyAddress);

  const ownChState: ClearinghouseQueryLike = {
    isError: ownBalances.isError,
    refetch: ownBalances.refetch,
  };
  const whaleState: WhaleClearinghouseQueryLike = {
    data: { assetPositions: whaleBalances.positions },
    isLoading: whaleBalances.isChLoading,
    isError: whaleBalances.isError,
    refetch: whaleBalances.refetch,
  };

  const data = selectPositionManagementData({
    readOnly,
    ownBalances,
    whaleBalances,
    ownChState,
    whaleState,
    ownOpenOrders,
    whaleOpenOrders,
  });
  const selectedOpenOrders = readOnly ? whaleOpenOrders : ownOpenOrders;

  return {
    readOnly,
    signingDisabled,
    ...data,
    tabCounts: selectTabCounts(data),
    balances: readOnly ? whaleBalances : ownBalances,
    openOrders: {
      data: selectedOpenOrders.data,
      isLoading: data.isOoLoading,
      isError: selectedOpenOrders.isError,
      refetch: selectedOpenOrders.refetch,
    },
  };
}
