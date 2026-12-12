import { useMemo, type ReactNode } from "react";
import type { AggregatedMarket } from "@0xsignal/shared";

import { MobilePageFrame } from "@/components/mobile/mobile-page-frame";
import type { MarketPrice } from "@/services/api";
import { useLiveMidPrice } from "@/features/trade/hooks/use-all-mids";
import { useLiveAssetCtx } from "@/features/trade/hooks/use-live-asset-ctx";

import {
  deriveMarketHeaderValues,
  formatHeaderCompactUsd,
  formatHeaderFunding,
  formatHeaderPrice,
  resolveLivePrice,
} from "../components/market-header-values";

interface MobileMarketInfoProps {
  readonly symbol: string;
  readonly displayName: string;
  readonly isSpot: boolean;
  readonly price: MarketPrice;
  readonly tradeAsset: AggregatedMarket | undefined;
  readonly onBack: () => void;
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border/40 py-2.5">
      <dt className="shrink-0 type-label text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate type-data font-medium tabular-nums">{children}</dd>
    </div>
  );
}

export function MobileMarketInfo({
  symbol,
  displayName,
  isSpot,
  price,
  tradeAsset,
  onBack,
}: MobileMarketInfoProps) {
  const mid = useLiveMidPrice(symbol);
  const upperMid = useLiveMidPrice(symbol.toUpperCase(), isSpot && symbol.toUpperCase() !== symbol);
  const ctx = useLiveAssetCtx(isSpot ? "" : symbol);
  const livePrice = useMemo(
    () =>
      resolveLivePrice({
        wsMid: mid ?? upperMid,
        tradeMarkPx: tradeAsset?.markPx,
        quote: price.quote,
      }),
    [mid, upperMid, tradeAsset?.markPx, price.quote],
  );
  const derived = deriveMarketHeaderValues({
    isSpot,
    livePrice,
    price,
    tradeAsset,
    ctx: isSpot ? undefined : ctx,
  });

  return (
    <MobilePageFrame
      title="Market info"
      onBack={onBack}
      rootData={{ "data-mobile-market-info": "" }}
    >
      <div className="px-(--app-page-pad) pt-2">
        <p className="type-label uppercase tracking-(--tracking-label) text-muted-foreground">
          {displayName} · {symbol}
        </p>
        <dl className="mt-2 flex flex-col">
          {!isSpot && (
            <InfoRow label="Oracle price">{formatHeaderPrice(derived.oraclePrice)}</InfoRow>
          )}
          <InfoRow label="24h Volume">{formatHeaderCompactUsd(derived.volume24h)}</InfoRow>
          {!isSpot && (
            <InfoRow label="Open interest">{formatHeaderCompactUsd(derived.openInterest)}</InfoRow>
          )}
          {!isSpot && (
            <InfoRow label="Funding / 8h">{formatHeaderFunding(derived.fundingRate)}</InfoRow>
          )}
          {derived.marketCap !== undefined && (
            <InfoRow label="Market cap">{formatHeaderCompactUsd(derived.marketCap)}</InfoRow>
          )}
          {derived.contractAddress !== undefined && (
            <InfoRow label="Contract">
              <a
                href={`https://app.hyperliquid.xyz/explorer/token/${derived.contractAddress}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-info hover:underline"
                title={derived.contractAddress}
              >
                {derived.contractAddress}
              </a>
            </InfoRow>
          )}
        </dl>
      </div>
    </MobilePageFrame>
  );
}
