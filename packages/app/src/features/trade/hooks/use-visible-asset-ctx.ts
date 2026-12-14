import { useEffect, useRef } from "react";
import type { AssetCtxStream } from "../lib/asset-ctx-stream";
import type { AssetCtxSnapshot } from "../lib/asset-ctx";
import { retainAssetCtx } from "./use-live-asset-ctx";

const COIN_SEPARATOR = "\u0000";

type CtxBatchUpdate = readonly [string, AssetCtxSnapshot];

type CtxBuffer = {
  push(coin: string, snapshot: AssetCtxSnapshot): void;
  flush(): void;
};

/** Last snapshot per coin, drained into one commit per flush. */
export function createCtxBuffer(commit: (updates: readonly CtxBatchUpdate[]) => void): CtxBuffer {
  const pending = new Map<string, AssetCtxSnapshot>();
  return {
    push(coin, snapshot) {
      pending.set(coin, snapshot);
    },
    flush() {
      if (pending.size === 0) return;
      const updates: CtxBatchUpdate[] = [];
      for (const [coin, snapshot] of pending) updates.push([coin, snapshot]);
      pending.clear();
      commit(updates);
    },
  };
}

export function visibleCoinsKey(coins: readonly string[]): string {
  return Array.from(new Set(coins)).join(COIN_SEPARATOR);
}

export type VisibleCoinsSync = {
  apply(coins: readonly string[]): void;
  dispose(): void;
};

export function createVisibleCoinsSync(stream: AssetCtxStream): VisibleCoinsSync {
  let lastKey: string | null = null;
  let disposed = false;

  return {
    apply(coins) {
      if (disposed) return;
      const key = visibleCoinsKey(coins);
      if (key === lastKey) return;
      lastKey = key;
      stream.setVisible(coins);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stream.dispose();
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
  const retainedRef = useRef<Map<string, () => void> | null>(null);
  const key = visibleCoinsKey(coins);

  useEffect(() => {
    const retained = retainedRef.current ?? new Map<string, () => void>();
    retainedRef.current = retained;

    const desired = new Set(key === "" ? [] : key.split(COIN_SEPARATOR));
    for (const coin of desired) {
      if (retained.has(coin)) continue;
      retained.set(coin, retainAssetCtx(coin));
    }

    const dropped: string[] = [];
    for (const coin of retained.keys()) {
      if (!desired.has(coin)) dropped.push(coin);
    }
    for (const coin of dropped) {
      retained.get(coin)?.();
      retained.delete(coin);
    }
  }, [key]);

  useEffect(() => {
    return () => {
      const retained = retainedRef.current;
      retainedRef.current = null;
      if (retained === null) return;
      for (const release of retained.values()) release();
      retained.clear();
    };
  }, []);
}
