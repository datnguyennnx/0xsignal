import { useEffect, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import type {
  ClearinghouseState,
  HistoricalOrderEntry,
  OpenOrder,
  SpotClearinghouseState,
  UserFill,
  UserFundingEntry,
} from "@0xsignal/shared";
import {
  getClearinghouseStatePublic,
  getHistoricalOrdersPublic,
  getOpenOrdersPublic,
  getPortfolio,
  getPortfolioPublic,
  getSpotClearinghouseStatePublic,
  getUserFillsPublic,
  getUserFundingPublic,
  getUserVaultEquities,
  getUserVaultEquitiesPublic,
} from "@/services/hl-rest-client";
import { queryKeys } from "@/lib/query-keys";
import { queryLoading } from "@/features/trade/hooks/use-user-data";
import { useOwnAddress } from "@/hooks/use-effective-address";
import { isPageHidden } from "@/lib/page-visibility";
import { useAuthStore } from "@/stores/use-auth-store";
import { useWhaleAccountStream } from "./use-whale-account-stream";

/** Pace of the public REST read while the whale stream is not confirmed. */
const WHALE_REST_FALLBACK_MS = 30 * 1000;

/** A hidden tab keeps its stale snapshot instead of polling in the background. */
function whaleRestRefetchInterval(restAllowed: boolean, live: boolean): number | false {
  return restAllowed && !live && !isPageHidden() ? WHALE_REST_FALLBACK_MS : false;
}

type WhaleStreamChannel = "clearinghouseState" | "spotState" | "openOrders" | "userFills";

interface WhaleChannelStatus {
  readonly live: boolean;
  readonly restAllowed: boolean;
}

type WhaleStatusMap = Readonly<Record<WhaleStreamChannel, WhaleChannelStatus>>;

/** No bridge mounted (or a page without a whale): REST is the only source. */
const IDLE_WHALE_STATUS: WhaleChannelStatus = { live: false, restAllowed: true };

const whaleStatusByAddress = new Map<string, WhaleStatusMap>();
const whaleStatusListeners = new Set<() => void>();

function notifyWhaleStatus(): void {
  for (const listener of whaleStatusListeners) listener();
}

function subscribeWhaleStatus(listener: () => void): () => void {
  whaleStatusListeners.add(listener);
  return () => {
    whaleStatusListeners.delete(listener);
  };
}

function readWhaleStatus(address: string, channel: WhaleStreamChannel): WhaleChannelStatus {
  if (address === "") return IDLE_WHALE_STATUS;
  return whaleStatusByAddress.get(address)?.[channel] ?? IDLE_WHALE_STATUS;
}

/** Reads the stream status the bridge publishes; it never subscribes itself. */
function useWhaleChannelStatus(
  address: string | undefined,
  channel: WhaleStreamChannel,
): WhaleChannelStatus {
  const user = address ?? "";
  return useSyncExternalStore(
    subscribeWhaleStatus,
    () => readWhaleStatus(user, channel),
    () => IDLE_WHALE_STATUS,
  );
}

/**
 * Mounts the one live account socket per address. It writes every whale query
 * key; the query hooks below only read the cache, so N consumers share one
 * subscription.
 */
export function useWhaleStreamBridge(address?: string): void {
  const stream = useWhaleAccountStream(address);
  const user = address ?? "";
  const { live: chLive, restAllowed: chRest } = stream.clearinghouseState;
  const { live: spotLive, restAllowed: spotRest } = stream.spotState;
  const { live: ordersLive, restAllowed: ordersRest } = stream.openOrders;
  const { live: fillsLive, restAllowed: fillsRest } = stream.userFills;

  useEffect(() => {
    if (user === "") return () => {};
    const status: WhaleStatusMap = {
      clearinghouseState: { live: chLive, restAllowed: chRest },
      spotState: { live: spotLive, restAllowed: spotRest },
      openOrders: { live: ordersLive, restAllowed: ordersRest },
      userFills: { live: fillsLive, restAllowed: fillsRest },
    };
    whaleStatusByAddress.set(user, status);
    notifyWhaleStatus();
    return () => {
      if (whaleStatusByAddress.delete(user)) notifyWhaleStatus();
    };
  }, [user, chLive, chRest, spotLive, spotRest, ordersLive, ordersRest, fillsLive, fillsRest]);
}

/** Own-account reads are wallet-scoped and auth-scoped; either half missing means no request. */
export function isOwnAccountQueryEnabled(
  enabled: boolean,
  ownAddress: string | undefined,
  isAuthenticated: boolean,
): boolean {
  return enabled && isAuthenticated && ownAddress !== undefined;
}

export function usePortfolio(enabled: boolean = true) {
  const ownAddress = useOwnAddress();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const query = useQuery({
    queryKey: queryKeys.user.portfolio(ownAddress ?? ""),
    queryFn: () => getPortfolio(ownAddress ?? ""),
    enabled: isOwnAccountQueryEnabled(enabled, ownAddress, isAuthenticated),
    staleTime: 30 * 1000,
    refetchOnWindowFocus: true,
  });
  return { ...query, isLoading: queryLoading(query) };
}

export function useUserVaultEquities(enabled: boolean = true) {
  const ownAddress = useOwnAddress();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const query = useQuery({
    queryKey: queryKeys.user.vaultEquities(ownAddress ?? ""),
    queryFn: () => getUserVaultEquities(ownAddress ?? ""),
    enabled: isOwnAccountQueryEnabled(enabled, ownAddress, isAuthenticated),
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  return { ...query, isLoading: queryLoading(query) };
}

/**
 * Read-only account data for a whale. Uses the public direct client only, so a
 * third party's data never travels through an authenticated backend call.
 */
export function useWhalePortfolio(address: string | undefined) {
  const query = useQuery({
    queryKey: queryKeys.whales.portfolio(address ?? ""),
    queryFn: () => getPortfolioPublic(address ?? ""),
    enabled: address !== undefined,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  });
  return { ...query, isLoading: queryLoading(query) };
}

export function useWhaleVaultEquities(address: string | undefined) {
  const query = useQuery({
    queryKey: queryKeys.whales.vaultEquities(address ?? ""),
    queryFn: () => getUserVaultEquitiesPublic(address ?? ""),
    enabled: address !== undefined,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  return { ...query, isLoading: queryLoading(query) };
}

/**
 * Public clearinghouse read for a third party. Direct-only and address-gated:
 * no wallet connection and no auth session are required to see the whale.
 */
interface WhaleClearinghouseQuery {
  readonly queryKey: readonly unknown[];
  readonly queryFn: () => Promise<ClearinghouseState>;
  readonly enabled: boolean;
  readonly staleTime: number;
  readonly refetchOnWindowFocus: boolean;
}

export function whaleClearinghouseStateQuery(address?: string): WhaleClearinghouseQuery {
  return {
    queryKey: queryKeys.whales.clearinghouseState(address ?? ""),
    queryFn: () => getClearinghouseStatePublic(address ?? ""),
    enabled: address !== undefined && address !== "",
    staleTime: 10 * 1000,
    refetchOnWindowFocus: false,
  };
}

export function useWhaleClearinghouseState(address?: string) {
  const { live, restAllowed } = useWhaleChannelStatus(address, "clearinghouseState");
  const base = whaleClearinghouseStateQuery(address);
  const query = useQuery({
    ...base,
    staleTime: live ? Infinity : base.staleTime,
    refetchOnWindowFocus: !live,
    refetchInterval: () => whaleRestRefetchInterval(restAllowed, live),
  });
  return { ...query, isLoading: queryLoading(query) };
}

/** Public spot balances for a third party; address-gated, never auth-gated. */
export function useWhaleSpotClearinghouseState(address?: string) {
  const { live, restAllowed } = useWhaleChannelStatus(address, "spotState");
  const query = useQuery<SpotClearinghouseState>({
    queryKey: queryKeys.whales.spotClearinghouseState(address ?? ""),
    queryFn: () => getSpotClearinghouseStatePublic(address ?? ""),
    enabled: address !== undefined && address !== "",
    staleTime: live ? Infinity : 30 * 1000,
    refetchOnWindowFocus: !live,
    refetchInterval: () => whaleRestRefetchInterval(restAllowed, live),
  });
  return { ...query, isLoading: queryLoading(query) };
}

export function useWhaleOpenOrders(address?: string) {
  const { live, restAllowed } = useWhaleChannelStatus(address, "openOrders");
  const query = useQuery<OpenOrder[]>({
    queryKey: queryKeys.whales.openOrders(address ?? ""),
    queryFn: () => getOpenOrdersPublic(address ?? ""),
    enabled: address !== undefined && address !== "",
    staleTime: live ? Infinity : 30 * 1000,
    refetchOnWindowFocus: !live,
    refetchInterval: () => whaleRestRefetchInterval(restAllowed, live),
  });
  return { ...query, isLoading: queryLoading(query) };
}

export function useWhaleFills(address?: string) {
  const { live, restAllowed } = useWhaleChannelStatus(address, "userFills");
  const query = useQuery<UserFill[]>({
    queryKey: queryKeys.whales.fills(address ?? ""),
    queryFn: () => getUserFillsPublic(address ?? ""),
    enabled: address !== undefined && address !== "",
    staleTime: live ? Infinity : 30 * 1000,
    refetchOnWindowFocus: !live,
    refetchInterval: () => whaleRestRefetchInterval(restAllowed, live),
  });
  return { ...query, isLoading: queryLoading(query) };
}

export function useWhaleFunding(address?: string) {
  const query = useQuery<UserFundingEntry[]>({
    queryKey: queryKeys.whales.userFunding(address ?? ""),
    queryFn: () => getUserFundingPublic(address ?? ""),
    enabled: address !== undefined && address !== "",
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  return { ...query, isLoading: queryLoading(query) };
}

export function useWhaleHistoricalOrders(address?: string) {
  const query = useQuery<HistoricalOrderEntry[]>({
    queryKey: queryKeys.whales.historicalOrders(address ?? ""),
    queryFn: () => getHistoricalOrdersPublic(address ?? ""),
    enabled: address !== undefined && address !== "",
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  return { ...query, isLoading: queryLoading(query) };
}
