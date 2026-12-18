import { isPageHidden } from "@/lib/page-visibility";
import { useAuthStore } from "@/stores/use-auth-store";

/** Pace of the REST read while the user stream is not confirmed. */
const USER_REST_FALLBACK_MS = 30_000;

/** Cap and TTL keep per-key WS stamps bounded across long sessions and address churn. */
export const USER_WS_WRITE_TRACKER_LIMIT = 256;
const USER_WS_WRITE_TTL_MS = 5 * 60 * 1000;

/**
 * When the newest WS frame landed for a query key. A REST read that started
 * before that instant must not overwrite the newer frame, so the queryFn
 * resolves to the cache instead of its own response.
 */
const lastWsWriteAt = new Map<string, number>();

const pruneExpiredWsWrites = (now: number): void => {
  for (const [key, writtenAt] of lastWsWriteAt) {
    if (now - writtenAt > USER_WS_WRITE_TTL_MS) lastWsWriteAt.delete(key);
  }
};

/** Stamp the key so any REST read already in flight gets discarded on return. */
export function markUserDataWsWrite(queryKey: readonly unknown[]): void {
  const now = Date.now();
  pruneExpiredWsWrites(now);
  const key = JSON.stringify(queryKey);
  lastWsWriteAt.delete(key);
  lastWsWriteAt.set(key, now);
  while (lastWsWriteAt.size > USER_WS_WRITE_TRACKER_LIMIT) {
    const oldest = lastWsWriteAt.keys().next().value;
    if (oldest === undefined) break;
    lastWsWriteAt.delete(oldest);
  }
}

/** Drop stamps when the authenticated session ends so they cannot leak across accounts. */
export function clearUserDataWsWrites(): void {
  lastWsWriteAt.clear();
}

let wasAuthenticated = useAuthStore.getState().isAuthenticated;
useAuthStore.subscribe((state) => {
  if (wasAuthenticated && !state.isAuthenticated) clearUserDataWsWrites();
  wasAuthenticated = state.isAuthenticated;
});

/**
 * Keep a WS frame that landed while the REST request was in flight. `startedAt`
 * is captured before the request; only a stamp strictly after it counts. The
 * guard itself never writes WS data, so it can never discard a newer frame —
 * it only drops the older REST response.
 */
export function resolveUserDataRestResult<T>(
  queryKey: readonly unknown[],
  startedAt: number,
  data: T,
  cached: () => T | undefined,
): T {
  const key = JSON.stringify(queryKey);
  const wsWriteAt = lastWsWriteAt.get(key);
  if (wsWriteAt === undefined) return data;
  if (Date.now() - wsWriteAt > USER_WS_WRITE_TTL_MS) {
    lastWsWriteAt.delete(key);
    return data;
  }
  return wsWriteAt > startedAt ? (cached() ?? data) : data;
}

/** Poll the REST fallback only while the stream is not live and the tab is visible. */
export function userRestRefetchInterval(live: boolean): number | false {
  return !live && !isPageHidden() ? USER_REST_FALLBACK_MS : false;
}
