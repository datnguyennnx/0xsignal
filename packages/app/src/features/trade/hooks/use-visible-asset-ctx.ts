import { useEffect, useRef } from "react";
import { useMarketDataStore } from "@/stores/use-market-data-store";
import { retainAssetCtx } from "./use-live-asset-ctx";

const COIN_SEPARATOR = "\u0000";
const IDLE_TIMEOUT_MS = 500;
const IDLE_FALLBACK_MS = 120;

export function visibleCoinsKey(coins: readonly string[]): string {
  return Array.from(new Set(coins)).join(COIN_SEPARATOR);
}

/** Runs after paint at the first idle window; the returned cancel owns the handle. */
export function scheduleIdleWork(run: () => void): () => void {
  if (typeof requestIdleCallback === "function") {
    const handle = requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS });
    return () => {
      cancelIdleCallback(handle);
    };
  }
  const handle = setTimeout(run, IDLE_FALLBACK_MS);
  return () => {
    clearTimeout(handle);
  };
}

export interface VisibleCtxRetainerOptions {
  readonly retain: (coin: string) => () => void;
  readonly hasSnapshot: (coin: string) => boolean;
  readonly schedule: (run: () => void) => () => void;
}

export interface VisibleCtxRetainer {
  setVisible(coins: readonly string[]): void;
  dispose(): void;
}

/**
 * Reconciles per-coin retains off the open path. The first pass waits for an
 * idle window, and coins with a stored snapshot keep it instead of paying for a
 * fresh subscription on every reopen.
 */
export function createVisibleCtxRetainer({
  retain,
  hasSnapshot,
  schedule,
}: VisibleCtxRetainerOptions): VisibleCtxRetainer {
  const retained = new Map<string, () => void>();
  let pendingCancel: (() => void) | null = null;
  let desired: readonly string[] = [];
  let lastKey: string | null = null;
  let disposed = false;

  const reconcile = (): void => {
    const next = new Set(desired);
    for (const coin of next) {
      if (retained.has(coin) || hasSnapshot(coin)) continue;
      retained.set(coin, retain(coin));
    }

    const dropped: string[] = [];
    for (const coin of retained.keys()) {
      if (!next.has(coin)) dropped.push(coin);
    }
    for (const coin of dropped) {
      retained.get(coin)?.();
      retained.delete(coin);
    }
  };

  const releaseAll = (): void => {
    for (const release of retained.values()) release();
    retained.clear();
  };

  return {
    setVisible(coins) {
      if (disposed) return;
      const key = visibleCoinsKey(coins);
      if (key === lastKey) return;
      lastKey = key;
      desired = coins;

      if (key === "") {
        pendingCancel?.();
        pendingCancel = null;
        reconcile();
        return;
      }

      if (pendingCancel !== null) return;
      pendingCancel = schedule(() => {
        pendingCancel = null;
        if (disposed) return;
        reconcile();
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      pendingCancel?.();
      pendingCancel = null;
      desired = [];
      releaseAll();
    },
  };
}

/**
 * Keep the visible markets' ctx live. This holds refcounted retains on the one
 * shared pipeline instead of opening a second stream, so a coin that is also on
 * the active-symbol screen is subscribed and parsed once, not twice. Coins that
 * stay visible across a window move keep their retain, so scrolling never churns
 * subscriptions.
 */
export function useVisibleAssetCtx(coins: readonly string[]): void {
  const key = visibleCoinsKey(coins);
  const retainerRef = useRef<VisibleCtxRetainer | null>(null);

  useEffect(() => {
    const retainer = createVisibleCtxRetainer({
      retain: retainAssetCtx,
      hasSnapshot: (coin) => useMarketDataStore.getState().assetCtx[coin] !== undefined,
      schedule: scheduleIdleWork,
    });
    retainerRef.current = retainer;
    return () => {
      retainer.dispose();
      retainerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const retainer = retainerRef.current;
    if (retainer === null) return;
    retainer.setVisible(key === "" ? [] : key.split(COIN_SEPARATOR));
  }, [key]);
}
