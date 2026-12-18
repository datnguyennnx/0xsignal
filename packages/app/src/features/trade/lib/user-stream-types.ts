import type {
  ClearinghouseState,
  OpenOrder,
  SpotClearinghouseState,
  UserFill,
} from "@0xsignal/shared";
import { isRecord } from "@/core/utils/identity";

/**
 * Documented per-IP limits. The SDK's internal guard allows 15 unique users;
 * the published cap is 10, so the app enforces the stricter number itself.
 */
export const USER_STREAM_LIMITS: {
  readonly uniqueUsers: number;
  readonly connections: number;
  readonly subscriptions: number;
} = {
  uniqueUsers: 10,
  connections: 10,
  subscriptions: 1000,
};

export type UserStreamChannel = "clearinghouseState" | "spotState" | "userFills" | "openOrders";

export type UserStreamConnectionState = "idle" | "connecting" | "open" | "closed";

/**
 * A failure is typed because the three cases need different UI: a rejected
 * subscribe is actionable, a socket close is transient, and auth-less means
 * the browser is not allowed to open the stream at all.
 */
export type UserStreamFailureKind = "subscribe-rejected" | "socket-closed" | "auth-required";

export interface UserStreamFailure {
  readonly kind: UserStreamFailureKind;
  readonly message: string;
}

// Full-state channels carry no snapshot flag on the wire: every message is a
// complete replacement, so they are surfaced as snapshots. userFills is the
// only incremental channel.
export interface ClearinghouseStreamEvent {
  readonly data: ClearinghouseState;
  readonly isSnapshot: true;
}

export interface SpotStateStreamEvent {
  readonly data: SpotClearinghouseState;
  readonly isSnapshot: true;
}

export interface UserFillsStreamEvent {
  readonly data: UserFill[];
  readonly isSnapshot: boolean;
}

export interface OpenOrdersStreamEvent {
  readonly data: readonly OpenOrder[];
  readonly isSnapshot: true;
}

export interface UserStreamEventMap {
  clearinghouseState: ClearinghouseStreamEvent;
  spotState: SpotStateStreamEvent;
  userFills: UserFillsStreamEvent;
  openOrders: OpenOrdersStreamEvent;
}

export type UserStreamWireEvent =
  | ClearinghouseStreamEvent
  | SpotStateStreamEvent
  | UserFillsStreamEvent
  | OpenOrdersStreamEvent;

export interface UserStreamSubscription {
  unsubscribe(): void;
}

export interface UpstreamSubscription {
  unsubscribe(): Promise<void>;
}

/**
 * The SDK-facing seam. Tests inject a fake so caps, refcounts and snapshot
 * handling are exercised without a socket.
 */
export interface UserStreamUpstream {
  subscribeClearinghouseState(
    user: string,
    listener: (event: ClearinghouseStreamEvent) => void,
  ): Promise<UpstreamSubscription>;
  subscribeSpotState(
    user: string,
    listener: (event: SpotStateStreamEvent) => void,
  ): Promise<UpstreamSubscription>;
  subscribeUserFills(
    user: string,
    listener: (event: UserFillsStreamEvent) => void,
  ): Promise<UpstreamSubscription>;
  subscribeOpenOrders(
    user: string,
    listener: (event: OpenOrdersStreamEvent) => void,
  ): Promise<UpstreamSubscription>;
  getConnectionState(): UserStreamConnectionState;
  onConnectionStateChange(listener: (state: UserStreamConnectionState) => void): () => void;
  onError?(listener: (error: Error) => void): () => void;
  /**
   * Forces a reconnect of the underlying socket. This is deliberately not a
   * close: closing the transport is terminal, while the SDK reconnects and
   * re-subscribes after a half-open socket.
   */
  reconnect(): void;
  /** True when no inbound message arrived within `maxAgeMs` (default 65s). */
  isStale(maxAgeMs?: number): boolean;
  dispose(): void;
}

export type ListenerHolder = {
  [C in UserStreamChannel]: {
    readonly channel: C;
    readonly listener: (event: UserStreamEventMap[C]) => void;
  };
}[UserStreamChannel];

interface UserStreamChannelSpec {
  readonly holder: () => ListenerHolder;
  readonly guard: (event: UserStreamWireEvent) => boolean;
  readonly deliver: (holders: ReadonlySet<ListenerHolder>, event: UserStreamWireEvent) => void;
  readonly subscribe: (
    upstream: UserStreamUpstream,
    user: string,
    listener: (event: UserStreamWireEvent) => void,
  ) => Promise<UpstreamSubscription>;
}

const noop = (): void => {};

const isClearinghouseEvent = (event: UserStreamWireEvent): event is ClearinghouseStreamEvent =>
  isRecord(event.data) && "marginSummary" in event.data;

const isSpotStateEvent = (event: UserStreamWireEvent): event is SpotStateStreamEvent =>
  isRecord(event.data) && "balances" in event.data;

const isUserFillsEvent = (event: UserStreamWireEvent): event is UserFillsStreamEvent =>
  Array.isArray(event.data);

const isOpenOrdersEvent = (event: UserStreamWireEvent): event is OpenOrdersStreamEvent =>
  Array.isArray(event.data);

/** Every per-channel difference lives in this one table. */
export const USER_STREAM_CHANNEL_TABLE: {
  readonly [C in UserStreamChannel]: UserStreamChannelSpec;
} = {
  clearinghouseState: {
    holder: (): ListenerHolder => ({ channel: "clearinghouseState", listener: noop }),
    guard: isClearinghouseEvent,
    deliver: (holders, event) => {
      if (!isClearinghouseEvent(event)) return;
      for (const holder of holders) {
        if (holder.channel === "clearinghouseState") holder.listener(event);
      }
    },
    subscribe: (upstream, user, listener) => upstream.subscribeClearinghouseState(user, listener),
  },
  spotState: {
    holder: (): ListenerHolder => ({ channel: "spotState", listener: noop }),
    guard: isSpotStateEvent,
    deliver: (holders, event) => {
      if (!isSpotStateEvent(event)) return;
      for (const holder of holders) {
        if (holder.channel === "spotState") holder.listener(event);
      }
    },
    subscribe: (upstream, user, listener) => upstream.subscribeSpotState(user, listener),
  },
  userFills: {
    holder: (): ListenerHolder => ({ channel: "userFills", listener: noop }),
    guard: isUserFillsEvent,
    deliver: (holders, event) => {
      if (!isUserFillsEvent(event)) return;
      for (const holder of holders) {
        if (holder.channel === "userFills") holder.listener(event);
      }
    },
    subscribe: (upstream, user, listener) => upstream.subscribeUserFills(user, listener),
  },
  openOrders: {
    holder: (): ListenerHolder => ({ channel: "openOrders", listener: noop }),
    guard: isOpenOrdersEvent,
    deliver: (holders, event) => {
      if (!isOpenOrdersEvent(event)) return;
      for (const holder of holders) {
        if (holder.channel === "openOrders") holder.listener(event);
      }
    },
    subscribe: (upstream, user, listener) => upstream.subscribeOpenOrders(user, listener),
  },
};

export interface UserStreamClient {
  subscribeClearinghouseState(
    user: string,
    listener: (event: ClearinghouseStreamEvent) => void,
  ): Promise<UserStreamSubscription>;
  subscribeSpotState(
    user: string,
    listener: (event: SpotStateStreamEvent) => void,
  ): Promise<UserStreamSubscription>;
  subscribeUserFills(
    user: string,
    listener: (event: UserFillsStreamEvent) => void,
  ): Promise<UserStreamSubscription>;
  subscribeOpenOrders(
    user: string,
    listener: (event: OpenOrdersStreamEvent) => void,
  ): Promise<UserStreamSubscription>;
  getConnectionState(): UserStreamConnectionState;
  onConnectionStateChange(listener: (state: UserStreamConnectionState) => void): () => void;
  getLastFailure(): UserStreamFailure | null;
  onFailureChange(listener: (failure: UserStreamFailure | null) => void): () => void;
  reportFailure(kind: UserStreamFailureKind, message: string): void;
  dispose(): void;
}

/** Upper bound on the merged history so a long session cannot grow without limit. */
const MAX_MERGED_FILLS = 2000;

const byTimeDescending = (a: UserFill, b: UserFill): number => b.time - a.time;

const isNonIncreasing = (fills: readonly UserFill[]): boolean => {
  for (let index = 1; index < fills.length; index += 1) {
    if (fills[index].time > fills[index - 1].time) return false;
  }
  return true;
};

/** Snapshot path: de-duplicate by input order, sort newest-first, then cap. */
const replaceFills = (fills: readonly UserFill[]): UserFill[] => {
  const seen = new Set<number>();
  const unique: UserFill[] = [];
  for (const fill of fills) {
    if (seen.has(fill.tid)) continue;
    seen.add(fill.tid);
    unique.push(fill);
  }
  if (isNonIncreasing(unique)) return unique.slice(0, MAX_MERGED_FILLS);
  return unique.toSorted(byTimeDescending).slice(0, MAX_MERGED_FILLS);
};

const insertSingleFill = (current: readonly UserFill[], next: UserFill): UserFill[] => {
  const newest = current[0];
  if (newest === undefined) return [next];

  if (next.time >= newest.time) {
    const merged: UserFill[] = [next];
    for (const fill of current) {
      if (fill.tid === next.tid) continue;
      merged.push(fill);
      if (merged.length === MAX_MERGED_FILLS) break;
    }
    return merged;
  }

  const oldest = current.at(-1) ?? newest;
  if (next.time < oldest.time) {
    if (current.length >= MAX_MERGED_FILLS) return current.slice(0, MAX_MERGED_FILLS);
    for (const fill of current) {
      if (fill.tid === next.tid) return current.slice(0, MAX_MERGED_FILLS);
    }
    return [...current, next];
  }

  let low = 0;
  let high = current.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (current[mid].time > next.time) low = mid + 1;
    else high = mid;
  }
  const insertAt = low;

  let duplicateIndex = -1;
  for (let index = 0; index < current.length; index += 1) {
    if (current[index].tid === next.tid) {
      duplicateIndex = index;
      break;
    }
  }
  if (duplicateIndex !== -1 && current[duplicateIndex].time > next.time) {
    return current.slice(0, MAX_MERGED_FILLS);
  }

  const merged: UserFill[] = [];
  for (let index = 0; index < insertAt && merged.length < MAX_MERGED_FILLS; index += 1) {
    merged.push(current[index]);
  }
  merged.push(next);
  for (let index = insertAt; index < current.length; index += 1) {
    if (index === duplicateIndex) continue;
    merged.push(current[index]);
    if (merged.length === MAX_MERGED_FILLS) break;
  }
  return merged;
};

const mergeUpdateFills = (current: readonly UserFill[], data: readonly UserFill[]): UserFill[] => {
  if (data.length === 0) return current.slice(0, MAX_MERGED_FILLS);
  if (data.length === 1) return insertSingleFill(current, data[0]);

  const incoming = isNonIncreasing(data) ? data : data.toSorted(byTimeDescending);
  if (current.length === 0) {
    const seen = new Set<number>();
    const merged: UserFill[] = [];
    for (const fill of incoming) {
      if (seen.has(fill.tid)) continue;
      seen.add(fill.tid);
      merged.push(fill);
      if (merged.length === MAX_MERGED_FILLS) break;
    }
    return merged;
  }

  const newestCurrent = current[0];
  const oldestIncoming = incoming.at(-1) ?? incoming[0];
  if (oldestIncoming.time >= newestCurrent.time) {
    const incomingTids = new Set<number>();
    const merged: UserFill[] = [];
    for (const fill of incoming) {
      if (incomingTids.has(fill.tid)) continue;
      incomingTids.add(fill.tid);
      merged.push(fill);
      if (merged.length === MAX_MERGED_FILLS) return merged;
    }
    for (const fill of current) {
      if (incomingTids.has(fill.tid)) continue;
      merged.push(fill);
      if (merged.length === MAX_MERGED_FILLS) break;
    }
    return merged;
  }

  const oldestCurrent = current.at(-1) ?? newestCurrent;
  if (current.length >= MAX_MERGED_FILLS && incoming[0].time < oldestCurrent.time) {
    return current.slice(0, MAX_MERGED_FILLS);
  }

  const merged: UserFill[] = [];
  const seen = new Set<number>();
  let incomingIndex = 0;
  let currentIndex = 0;
  while (
    merged.length < MAX_MERGED_FILLS &&
    (incomingIndex < incoming.length || currentIndex < current.length)
  ) {
    const incomingIsNewer =
      incomingIndex < incoming.length &&
      currentIndex < current.length &&
      incoming[incomingIndex].time >= current[currentIndex].time;
    const takeIncoming = currentIndex >= current.length || incomingIsNewer;
    const next = takeIncoming ? incoming[incomingIndex++] : current[currentIndex++];
    if (seen.has(next.tid)) continue;
    seen.add(next.tid);
    merged.push(next);
  }
  return merged;
};

/** Snapshot replaces, update merges newest-first and de-duplicates by fill id. */
export function mergeUserFills(
  current: readonly UserFill[] | undefined,
  event: UserFillsStreamEvent,
): UserFill[] {
  if (event.isSnapshot || current === undefined) return replaceFills(event.data);
  return mergeUpdateFills(current, event.data);
}

/** Coalesce all frames queued for one paint into at most one merge per snapshot boundary. */
export function mergeUserFillsBatch(
  current: readonly UserFill[] | undefined,
  events: readonly UserFillsStreamEvent[],
): UserFill[] {
  if (events.length === 0) return current === undefined ? [] : current.slice(0, MAX_MERGED_FILLS);

  let lastSnapshotIndex = -1;
  for (let index = events.length - 1; index >= 0; index -= 1) {
    if (events[index].isSnapshot) {
      lastSnapshotIndex = index;
      break;
    }
  }

  let result: readonly UserFill[] | undefined;
  let updateIndex: number;
  if (lastSnapshotIndex >= 0) {
    result = replaceFills(events[lastSnapshotIndex].data);
    updateIndex = lastSnapshotIndex + 1;
  } else {
    result = current;
    updateIndex = 0;
  }

  if (result === undefined && updateIndex < events.length) {
    result = replaceFills(events[updateIndex].data);
    updateIndex += 1;
  }
  if (updateIndex >= events.length) return result === undefined ? [] : result.slice();
  if (events.length - updateIndex === 1) return mergeUserFills(result, events[updateIndex]);

  const combined: UserFill[] = [];
  for (let index = events.length - 1; index >= updateIndex; index -= 1) {
    combined.push(...events[index].data);
  }
  return mergeUserFills(result, { data: combined, isSnapshot: false });
}
