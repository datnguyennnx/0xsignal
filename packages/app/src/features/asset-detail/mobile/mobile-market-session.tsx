import { useMemo } from "react";
import type { AggregatedMarket } from "@0xsignal/shared";
import { cn } from "cn";

import { Surface } from "@/components/surface/surface";
import { NULL_PLACEHOLDER, formatSize } from "@/core/utils/formatters";
import { useLiveMidPrice } from "@/features/trade/hooks/use-all-mids";
import { useLiveAssetCtx } from "@/features/trade/hooks/use-live-asset-ctx";
import {
  lastPriceToneClass,
  useBestBidAsk,
  useLastPriceTone,
} from "@/features/trade/utils/last-price-tone";
import type { MarketPrice } from "@/services/api";

import {
  deriveMarketHeaderValues,
  formatHeaderCompactUsd,
  formatHeaderPrice,
  formatHeaderSignedPercent,
  resolveLivePrice,
} from "../components/market-header-values";

interface MarketSessionSectionProps {
  readonly symbol: string;
  readonly isSpot: boolean;
  readonly price: MarketPrice;
  readonly tradeAsset: AggregatedMarket | undefined;
  readonly priceError?: boolean | undefined;
  readonly onRetryPrice?: (() => void) | undefined;
}

function SessionStat({ label, value }: { label: string; value: string }) {
  return (
    <div data-mobile-session-stat className="flex min-w-0 items-baseline justify-between gap-2">
      <dt className="shrink-0 type-label text-muted-foreground">{label}</dt>
      <dd className="truncate type-data font-medium tabular-nums text-foreground">{value}</dd>
    </div>
  );
}

/** The root screen and the chart view draw the same session block from the same live sources. */
export function MarketSessionSection({
  symbol,
  isSpot,
  price,
  tradeAsset,
  priceError = false,
  onRetryPrice,
}: MarketSessionSectionProps) {
  const upperSymbol = symbol.toUpperCase();
  const mid = useLiveMidPrice(symbol);
  const upperMid = useLiveMidPrice(upperSymbol, isSpot && upperSymbol !== symbol);
  const ctx = useLiveAssetCtx(isSpot ? "" : symbol);
  const wsMid = mid ?? upperMid;
  const tradeMarkPx = tradeAsset?.markPx;
  const livePrice = useMemo(
    () => resolveLivePrice({ wsMid, tradeMarkPx, quote: price.quote }),
    [wsMid, tradeMarkPx, price.quote],
  );
  const derived = deriveMarketHeaderValues({
    isSpot,
    livePrice,
    price,
    tradeAsset,
    ctx: isSpot ? undefined : ctx,
  });
  const tone = lastPriceToneClass(useLastPriceTone(symbol, useBestBidAsk(symbol)));

  const changeTone =
    derived.change24hPct === null
      ? "text-muted-foreground"
      : derived.change24hPct >= 0
        ? "text-gain"
        : "text-loss";
  const high24h =
    typeof price.high24h === "number" ? formatHeaderPrice(price.high24h) : NULL_PLACEHOLDER;
  const low24h =
    typeof price.low24h === "number" ? formatHeaderPrice(price.low24h) : NULL_PLACEHOLDER;
  const volumeBase =
    derived.volume24h !== null && derived.markPrice !== null && derived.markPrice > 0
      ? formatSize(derived.volume24h / derived.markPrice)
      : NULL_PLACEHOLDER;

  return (
    <Surface
      as="section"
      aria-label="Market session"
      data-chart-price-block
      surfaceRole="card"
      className="flex w-full min-w-0 items-center justify-between gap-3 p-2"
    >
      {priceError ? (
        <div
          role="alert"
          className="flex min-w-0 flex-1 flex-col items-start justify-center gap-0.5"
        >
          <span className="type-body text-muted-foreground">Couldn&apos;t load the price.</span>
          {onRetryPrice !== undefined && (
            <button
              type="button"
              onClick={onRetryPrice}
              className="focus-ring press hit-area inline-flex h-(--control-h) items-center px-1 type-label font-semibold text-info"
            >
              Retry
            </button>
          )}
        </div>
      ) : (
        <div
          data-chart-price
          className="flex min-w-0 flex-1 flex-col items-start justify-center gap-0.5"
        >
          <span
            data-chart-last
            className={cn(
              "truncate type-title text-[1.75rem] leading-none font-semibold tabular-nums",
              tone,
            )}
          >
            {formatHeaderPrice(derived.markPrice)}
          </span>
          <span className={cn("type-data font-semibold tabular-nums", changeTone)}>
            {formatHeaderSignedPercent(derived.change24hPct)}
          </span>
        </div>
      )}

      <dl
        data-chart-stats
        className="grid w-[52%] max-w-[11.5rem] shrink-0 grid-cols-1 content-center gap-y-0.5"
      >
        <SessionStat label="24h High" value={high24h} />
        <SessionStat label="24h Low" value={low24h} />
        <SessionStat label="24h Vol BTC" value={volumeBase} />
        <SessionStat label="24h Vol USDC" value={formatHeaderCompactUsd(derived.volume24h)} />
      </dl>
    </Surface>
  );
}
