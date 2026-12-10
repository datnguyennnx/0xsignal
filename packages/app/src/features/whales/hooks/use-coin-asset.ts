import { useMemo } from "react";
import type { AggregatedMarket } from "@0xsignal/shared";

import { useHyperliquidMeta } from "@/features/trade/hooks/use-hyperliquid-meta";
import { useLiveAssetCtx } from "@/features/trade/hooks/use-live-asset-ctx";

import { parsePx, parseWireNumber, resolveCoinAsset, type CoinAsset } from "../lib/coin-models";

const NO_MARKETS: readonly AggregatedMarket[] = [];

export function useCoinAsset(coin: string): CoinAsset {
  const { meta } = useHyperliquidMeta();
  const asset = useMemo(() => resolveCoinAsset(meta ?? NO_MARKETS, coin), [meta, coin]);
  const wsCoin = asset !== undefined && asset.marketType !== "spot" ? asset.rawCoin : "";
  const ctx = useLiveAssetCtx(wsCoin);
  const funding = ctx?.funding ?? parseWireNumber(asset?.funding);

  return {
    asset,
    liveMarkPx: ctx?.markPx ?? null,
    markPx: parsePx(asset?.markPx),
    prevDayPx: ctx?.prevDayPx ?? parsePx(asset?.prevDayPx),
    fundingRate: funding === null ? null : funding * 8,
    dayNtlVlm: ctx?.dayNtlVlm ?? parseWireNumber(asset?.dayNtlVlm),
    openInterest: ctx?.openInterest ?? parseWireNumber(asset?.openInterest),
  };
}
