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

const assetCtxSubscriptions = new Map<string, AssetCtxSubscription>();

function openAssetCtx(coin: string): (() => void) | null {
  try {
    return subscribeAssetCtx(coin, (raw) => {
      const snapshot = parseAssetCtx(raw);
      if (snapshot === null) return;
      useMarketDataStore.getState().applyAssetCtx(coin, snapshot);
    });
  } catch {
    return null;
  }
}

function retainAssetCtx(coin: string): () => void {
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
    subscription.unsubscribe();
  };
}

export function useLiveAssetCtx(coin: string): AssetCtxSnapshot | undefined {
  const snapshot = useAssetCtx(coin);
  useEffect(() => retainAssetCtx(coin), [coin]);
  return snapshot;
}
