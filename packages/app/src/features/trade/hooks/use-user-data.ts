import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type {
  ClearinghouseState,
  OpenOrder,
  SpotClearinghouseState,
  UserFill,
} from "@0xsignal/shared";
import { api } from "@/services/api";
import { getHistoricalOrders } from "@/services/hl-rest-client";
import { queryKeys } from "@/lib/query-keys";
import {
  getUserStreamConnectionState,
  onUserStreamConnectionStateChange,
  reportUserStreamFailure,
  subscribeClearinghouseState,
  subscribeOpenOrders,
  subscribeSpotState,
  subscribeUserFills,
  type UserStreamChannel,
  type UserStreamConnectionState,
  type UserStreamEventMap,
  type UserStreamSubscription,
} from "../lib/user-stream-default";
import {
  mergeUserFillsBatch,
  type ClearinghouseStreamEvent,
  type OpenOrdersStreamEvent,
  type SpotStateStreamEvent,
  type UserFillsStreamEvent,
} from "../lib/user-stream-types";
import {
  markUserDataWsWrite,
  resolveUserDataRestResult,
  userRestRefetchInterval,
} from "./user-query-race";
import { useUserQueryGate } from "./use-user-query-gate";

const subscribeToConnectionState = (onChange: () => void): (() => void) =>
  onUserStreamConnectionStateChange(() => {
    onChange();
  });

const getServerConnectionState = (): UserStreamConnectionState => "idle";

type ChannelStatus = "pending" | "confirmed" | "failed";

interface ChannelBinding {
  refCount: number;
  status: ChannelStatus;
  subscription: Promise<UserStreamSubscription> | null;
}

interface UserStreamEntry {
  refCount: number;
  readonly queryClient: QueryClient;
  readonly channels: Map<UserStreamChannel, ChannelBinding>;
}

interface UserChannelDefinition<K extends UserStreamChannel> {
  readonly subscribe: (
    user: string,
    listener: (event: UserStreamEventMap[K]) => void,
  ) => Promise<UserStreamSubscription>;
  readonly write: (queryClient: QueryClient, user: string, event: UserStreamEventMap[K]) => void;
}

interface PendingClearinghouseWrite {
  readonly queryClient: QueryClient;
  event: ClearinghouseStreamEvent;
}

interface PendingSpotWrite {
  readonly queryClient: QueryClient;
  event: SpotStateStreamEvent;
}

interface PendingOpenOrdersWrite {
  readonly queryClient: QueryClient;
  event: OpenOrdersStreamEvent;
}

interface PendingFillsWrite {
  readonly queryClient: QueryClient;
  readonly events: UserFillsStreamEvent[];
}

const pendingClearinghouseWrites = new Map<string, PendingClearinghouseWrite>();
const pendingSpotWrites = new Map<string, PendingSpotWrite>();
const pendingOpenOrdersWrites = new Map<string, PendingOpenOrdersWrite>();
const pendingFillsWrites = new Map<string, PendingFillsWrite>();
let userWriteFrameId: number | null = null;

const hasPendingUserWrites = (): boolean =>
  pendingClearinghouseWrites.size > 0 ||
  pendingSpotWrites.size > 0 ||
  pendingOpenOrdersWrites.size > 0 ||
  pendingFillsWrites.size > 0;

const commitPendingUserWrites = (): void => {
  if (pendingClearinghouseWrites.size > 0) {
    const entries = [...pendingClearinghouseWrites];
    pendingClearinghouseWrites.clear();
    for (const [user, pending] of entries) {
      const key = queryKeys.user.clearinghouseState(user);
      markUserDataWsWrite(key);
      pending.queryClient.setQueryData(key, pending.event.data);
    }
  }
  if (pendingSpotWrites.size > 0) {
    const entries = [...pendingSpotWrites];
    pendingSpotWrites.clear();
    for (const [user, pending] of entries) {
      const key = queryKeys.user.spotClearinghouseState(user);
      markUserDataWsWrite(key);
      pending.queryClient.setQueryData<SpotClearinghouseState>(key, pending.event.data);
    }
  }
  if (pendingOpenOrdersWrites.size > 0) {
    const entries = [...pendingOpenOrdersWrites];
    pendingOpenOrdersWrites.clear();
    for (const [user, pending] of entries) {
      const key = queryKeys.user.openOrders(user);
      markUserDataWsWrite(key);
      pending.queryClient.setQueryData<readonly OpenOrder[]>(key, pending.event.data);
    }
  }
  if (pendingFillsWrites.size > 0) {
    const entries = [...pendingFillsWrites];
    pendingFillsWrites.clear();
    for (const [user, pending] of entries) {
      const key = queryKeys.user.fills(user);
      markUserDataWsWrite(key);
      pending.queryClient.setQueryData<UserFill[]>(key, (previous) =>
        mergeUserFillsBatch(previous, pending.events),
      );
    }
  }
};

const scheduleUserWriteFlush = (): void => {
  if (typeof requestAnimationFrame !== "function") {
    commitPendingUserWrites();
    return;
  }
  if (userWriteFrameId !== null) return;
  userWriteFrameId = requestAnimationFrame(() => {
    userWriteFrameId = null;
    commitPendingUserWrites();
  });
};

const cancelPendingUserWrite = (user: string, channel: UserStreamChannel): void => {
  switch (channel) {
    case "clearinghouseState":
      pendingClearinghouseWrites.delete(user);
      break;
    case "spotState":
      pendingSpotWrites.delete(user);
      break;
    case "openOrders":
      pendingOpenOrdersWrites.delete(user);
      break;
    case "userFills":
      pendingFillsWrites.delete(user);
      break;
  }
  if (hasPendingUserWrites() || userWriteFrameId === null) return;
  if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(userWriteFrameId);
  userWriteFrameId = null;
};

const channelDefinitions = {
  clearinghouseState: {
    subscribe: subscribeClearinghouseState,
    write: (queryClient, user, event) => {
      const existing = pendingClearinghouseWrites.get(user);
      if (existing === undefined) pendingClearinghouseWrites.set(user, { queryClient, event });
      else existing.event = event;
      scheduleUserWriteFlush();
    },
  },
  spotState: {
    subscribe: subscribeSpotState,
    write: (queryClient, user, event) => {
      const existing = pendingSpotWrites.get(user);
      if (existing === undefined) pendingSpotWrites.set(user, { queryClient, event });
      else existing.event = event;
      scheduleUserWriteFlush();
    },
  },
  openOrders: {
    subscribe: subscribeOpenOrders,
    write: (queryClient, user, event) => {
      const existing = pendingOpenOrdersWrites.get(user);
      if (existing === undefined) pendingOpenOrdersWrites.set(user, { queryClient, event });
      else existing.event = event;
      scheduleUserWriteFlush();
    },
  },
  userFills: {
    subscribe: subscribeUserFills,
    write: (queryClient, user, event) => {
      const existing = pendingFillsWrites.get(user);
      if (existing === undefined) pendingFillsWrites.set(user, { queryClient, events: [event] });
      else existing.events.push(event);
      scheduleUserWriteFlush();
    },
  },
} satisfies { [K in UserStreamChannel]: UserChannelDefinition<K> };

const userStreamRegistry = new Map<string, UserStreamEntry>();
const registryListeners = new Map<string, Set<() => void>>();

const channelListenerKey = (user: string, channel: UserStreamChannel): string =>
  `${channel}:${user}`;

const notifyChannel = (user: string, channel: UserStreamChannel): void => {
  const listeners = registryListeners.get(channelListenerKey(user, channel));
  if (listeners === undefined) return;
  for (const listener of listeners) listener();
};

const subscribeChannelStatus = (
  user: string,
  channel: UserStreamChannel,
  listener: () => void,
): (() => void) => {
  const key = channelListenerKey(user, channel);
  const existing = registryListeners.get(key);
  const target = existing ?? new Set<() => void>();
  if (existing === undefined) registryListeners.set(key, target);
  target.add(listener);
  return () => {
    target.delete(listener);
    if (target.size === 0) registryListeners.delete(key);
  };
};

const readChannelStatus = (user: string, channel: UserStreamChannel): ChannelStatus =>
  userStreamRegistry.get(user)?.channels.get(channel)?.status ?? "pending";

function startChannel(
  entry: UserStreamEntry,
  channel: UserStreamChannel,
  user: string,
): Promise<UserStreamSubscription> {
  switch (channel) {
    case "clearinghouseState":
      return subscribeClearinghouseState(user, (event) => {
        channelDefinitions.clearinghouseState.write(entry.queryClient, user, event);
      });
    case "spotState":
      return subscribeSpotState(user, (event) => {
        channelDefinitions.spotState.write(entry.queryClient, user, event);
      });
    case "openOrders":
      return subscribeOpenOrders(user, (event) => {
        channelDefinitions.openOrders.write(entry.queryClient, user, event);
      });
    case "userFills":
      return subscribeUserFills(user, (event) => {
        channelDefinitions.userFills.write(entry.queryClient, user, event);
      });
    default:
      return Promise.reject(new Error(`Unhandled user stream channel: ${String(channel)}`));
  }
}

function releaseChannel(entry: UserStreamEntry, user: string, channel: UserStreamChannel): void {
  const binding = entry.channels.get(channel);
  if (binding === undefined) return;
  binding.refCount -= 1;
  if (binding.refCount > 0) return;

  entry.channels.delete(channel);
  cancelPendingUserWrite(user, channel);
  const subscription = binding.subscription;
  binding.subscription = null;
  if (subscription !== null) {
    void subscription
      .then((active) => {
        active.unsubscribe();
        return null;
      })
      .catch(() => null);
  }
}

function acquireUserChannel(
  user: string,
  channel: UserStreamChannel,
  queryClient: QueryClient,
): () => void {
  if (user === "") return () => {};

  let entry = userStreamRegistry.get(user);
  if (entry === undefined) {
    entry = { refCount: 0, queryClient, channels: new Map() };
    userStreamRegistry.set(user, entry);
  }
  entry.refCount += 1;

  const binding = entry.channels.get(channel);
  if (binding === undefined) {
    const created: ChannelBinding = { refCount: 1, status: "pending", subscription: null };
    entry.channels.set(channel, created);
    const subscription = startChannel(entry, channel, user);
    created.subscription = subscription;
    subscription
      .then(() => {
        if (created.status === "pending") {
          created.status = "confirmed";
          notifyChannel(user, channel);
        }
        return null;
      })
      .catch((error: unknown) => {
        if (created.status === "pending") {
          created.status = "failed";
          notifyChannel(user, channel);
          reportUserStreamFailure(
            "subscribe-rejected",
            error instanceof Error ? error.message : String(error),
          );
        }
      });
  } else {
    binding.refCount += 1;
  }

  notifyChannel(user, channel);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    releaseChannel(entry, user, channel);
    entry.refCount -= 1;
    if (entry.refCount > 0) {
      notifyChannel(user, channel);
      return;
    }
    const remainingChannels = [...entry.channels.keys()];
    for (const remaining of remainingChannels) releaseChannel(entry, user, remaining);
    userStreamRegistry.delete(user);
    notifyChannel(user, channel);
    for (const remaining of remainingChannels) notifyChannel(user, remaining);
  };
}

function useUserStreamChannel(user: string, channel: UserStreamChannel, enabled: boolean): boolean {
  const queryClient = useQueryClient();
  const connectionState = useSyncExternalStore(
    subscribeToConnectionState,
    getUserStreamConnectionState,
    getServerConnectionState,
  );

  useEffect(() => {
    if (!enabled || user === "") return () => {};
    return acquireUserChannel(user, channel, queryClient);
  }, [enabled, user, channel, queryClient]);

  const subscribeStatus = useCallback(
    (onChange: () => void) => {
      if (!enabled || user === "") return () => {};
      return subscribeChannelStatus(user, channel, onChange);
    },
    [enabled, user, channel],
  );
  const status = useSyncExternalStore(
    subscribeStatus,
    () => (enabled && user !== "" ? readChannelStatus(user, channel) : "pending"),
    () => "pending",
  );

  return enabled && user !== "" && status === "confirmed" && connectionState === "open";
}

export interface QueryLoadingLike {
  readonly isLoading?: boolean | undefined;
  readonly isPending?: boolean | undefined;
  readonly fetchStatus?: string | undefined;
}

/** A gated query that has not settled is still loading, even before its fetch starts. */
export function queryLoading(query: QueryLoadingLike): boolean {
  return query.isLoading === true || (query.isPending === true && query.fetchStatus !== "idle");
}

export function useClearinghouseState(enabled: boolean = true) {
  const gate = useUserQueryGate(enabled);
  const queryClient = useQueryClient();
  const key = queryKeys.user.clearinghouseState(gate.walletAddress);

  const live = useUserStreamChannel(gate.walletAddress, "clearinghouseState", gate.enabled);
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ queryKey }) => {
      const startedAt = Date.now();
      const data = await api.getUserClearinghouseState(gate.walletAddress);
      return resolveUserDataRestResult(queryKey, startedAt, data, () =>
        queryClient.getQueryData<ClearinghouseState>(queryKey),
      );
    },
    enabled: gate.enabled,
    staleTime: live ? Infinity : 10 * 1000,
    refetchOnWindowFocus: !live,
    refetchInterval: () => userRestRefetchInterval(live),
  });
  return { ...query, isLoading: queryLoading(query) };
}

export function useSpotClearinghouseState(enabled: boolean = true) {
  const gate = useUserQueryGate(enabled);
  const queryClient = useQueryClient();
  const key = queryKeys.user.spotClearinghouseState(gate.walletAddress);

  const live = useUserStreamChannel(gate.walletAddress, "spotState", gate.enabled);
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ queryKey }) => {
      const startedAt = Date.now();
      const data = await api.getUserSpotClearinghouseState(gate.walletAddress);
      return resolveUserDataRestResult(queryKey, startedAt, data, () =>
        queryClient.getQueryData<SpotClearinghouseState>(queryKey),
      );
    },
    enabled: gate.enabled,
    staleTime: live ? Infinity : 10 * 1000,
    refetchOnWindowFocus: !live,
    refetchInterval: () => userRestRefetchInterval(live),
  });
  return { ...query, isLoading: queryLoading(query) };
}

export function useOpenOrders(enabled: boolean = true) {
  const gate = useUserQueryGate(enabled);
  const queryClient = useQueryClient();
  const key = queryKeys.user.openOrders(gate.walletAddress);

  const live = useUserStreamChannel(gate.walletAddress, "openOrders", gate.enabled);
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ queryKey }) => {
      const startedAt = Date.now();
      const data: readonly OpenOrder[] = await api.getUserFrontendOpenOrders(gate.walletAddress);
      return resolveUserDataRestResult(queryKey, startedAt, data, () =>
        queryClient.getQueryData<readonly OpenOrder[]>(queryKey),
      );
    },
    enabled: gate.enabled,
    staleTime: live ? Infinity : 30 * 1000,
    refetchOnWindowFocus: !live,
    refetchInterval: () => userRestRefetchInterval(live),
  });
  return { ...query, isLoading: queryLoading(query) };
}

export function useHistoricalOrders(enabled: boolean = true) {
  const gate = useUserQueryGate(enabled);
  const query = useQuery({
    queryKey: queryKeys.user.historicalOrders(gate.walletAddress),
    queryFn: () => getHistoricalOrders(gate.walletAddress),
    enabled: gate.enabled,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
  return { ...query, isLoading: queryLoading(query) };
}

export function useUserFills(enabled: boolean = true) {
  const gate = useUserQueryGate(enabled);
  const queryClient = useQueryClient();
  const key = queryKeys.user.fills(gate.walletAddress);

  const live = useUserStreamChannel(gate.walletAddress, "userFills", gate.enabled);
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ queryKey }) => {
      const startedAt = Date.now();
      const data = await api.getUserFills(gate.walletAddress);
      return resolveUserDataRestResult(queryKey, startedAt, data, () =>
        queryClient.getQueryData<UserFill[]>(queryKey),
      );
    },
    enabled: gate.enabled,
    staleTime: live ? Infinity : 30 * 1000,
    refetchOnWindowFocus: !live,
    refetchInterval: () => userRestRefetchInterval(live),
  });
  return { ...query, isLoading: queryLoading(query) };
}
