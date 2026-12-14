import { useEffect } from "react";

import type { AssetCtxSnapshot } from "@/core/market-stream-port";
import { useAssetCtx, useMarketDataStore } from "@/stores/use-market-data-store";

import { parseAssetCtx } from "../lib/asset-ctx";
import { subscribeAssetCtx } from "../lib/hyperliquid-sink";

const noop = (): void => undefined;

interface AssetCtxSubscription {
  consumers: number;
  readonly unsubscribe: () => void;
}

/**
 * The only asset-ctx pipeline: one socket subscription per coin, one parse per
 * frame's worth of ctx frames, shared by every consumer of that coin. The
 * visible-market list and the active-symbol hooks all retain from here, so a coin
 * on screen is never parsed or stored twice.
 */
const assetCtxSubscriptions = new Map<string, AssetCtxSubscription>();

/** Newest snapshot per coin waiting for the next paint; one store write per frame. */
const pendingAssetCtx = new Map<string, AssetCtxSnapshot>();
let ctxFrameId = 0;

const flushAssetCtx = (): void => {
  ctxFrameId = 0;
  if (pendingAssetCtx.size === 0) return;
  const updates: (readonly [string, AssetCtxSnapshot])[] = [];
  for (const [coin, snapshot] of pendingAssetCtx) updates.push([coin, snapshot]);
  pendingAssetCtx.clear();
  useMarketDataStore.getState().applyAssetCtxBatch(updates);
};

const scheduleAssetCtxFlush = (): void => {
  if (ctxFrameId !== 0) return;
  if (typeof requestAnimationFrame !== "function") {
    flushAssetCtx();
    return;
  }
  ctxFrameId = requestAnimationFrame(flushAssetCtx);
};

function openAssetCtx(coin: string): (() => void) | null {
  try {
    return subscribeAssetCtx(coin, (raw) => {
      const snapshot = parseAssetCtx(raw);
      if (snapshot === null) return;
      pendingAssetCtx.set(coin, snapshot);
      scheduleAssetCtxFlush();
    });
  } catch {
    return null;
  }
}

/** Hold one subscription on a coin until the returned release runs. */
export function retainAssetCtx(coin: string): () => void {
  if (coin === "") return noop;

  const existing = assetCtxSubscriptions.get(coin);
  if (existing === undefined) {
    const unsubscribe = openAssetCtx(coin);
    if (unsubscribe === null) return noop;
    assetCtxSubscriptions.set(coin, { consumers: 1, unsubscribe });
  } else {
    existing.consumers += 1;
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;

    const subscription = assetCtxSubscriptions.get(coin);
    if (subscription === undefined) return;
    subscription.consumers -= 1;
    if (subscription.consumers > 0) return;
    assetCtxSubscriptions.delete(coin);
    pendingAssetCtx.delete(coin);
    subscription.unsubscribe();
  };
}

export function useLiveAssetCtx(coin: string): AssetCtxSnapshot | undefined {
  const snapshot = useAssetCtx(coin);
  useEffect(() => retainAssetCtx(coin), [coin]);
  return snapshot;
}
