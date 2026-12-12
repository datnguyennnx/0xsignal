import { useMemo, useState } from "react";
import type { AggregatedMarket } from "@0xsignal/shared";
import { BellPlus, ChevronDown, Ellipsis, Star } from "lucide-react";
import { cn } from "cn";

import { MobileBackHeader } from "@/components/mobile/mobile-back-header";
import { MobileGlassIconButton } from "@/components/mobile/mobile-glass-icon-button";
import { NULL_PLACEHOLDER, formatSize } from "@/core/utils/formatters";
import type { MarketPrice } from "@/services/api";
import { useLiveMidPrice } from "@/features/trade/hooks/use-all-mids";
import { useLiveAssetCtx } from "@/features/trade/hooks/use-live-asset-ctx";

import {
  deriveMarketHeaderValues,
  formatHeaderCompactUsd,
  formatHeaderPrice,
  formatHeaderSignedPercent,
  resolveLivePrice,
} from "../components/market-header-values";

interface MobileChartDetailProps {
  readonly symbol: string;
  readonly displayName: string;
  readonly isSpot: boolean;
  readonly price: MarketPrice;
  readonly tradeAsset: AggregatedMarket | undefined;
  readonly priceError?: boolean | undefined;
  readonly onBack: () => void;
  readonly onOpenMarketPicker: () => void;
  readonly onOpenMenu: () => void;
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

interface MarketSessionSectionProps {
  readonly price: MarketPrice;
  readonly derived: ReturnType<typeof deriveMarketHeaderValues>;
  readonly priceError: boolean;
  readonly onRetryPrice?: (() => void) | undefined;
}

function MarketSessionSection({
  price,
  derived,
  priceError,
  onRetryPrice,
}: MarketSessionSectionProps) {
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
    <section aria-label="Market session" className="flex shrink-0 flex-col gap-2 pt-1">
      {priceError ? (
        <div role="alert" className="flex items-center gap-2">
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
        <div className="flex items-baseline gap-2">
          <span className="type-title text-[2rem] font-semibold leading-none tabular-nums">
            {formatHeaderPrice(derived.markPrice)}
          </span>
          <span className={cn("type-data font-semibold tabular-nums", changeTone)}>
            {formatHeaderSignedPercent(derived.change24hPct)}
          </span>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 border-t border-border/40 pt-2">
        <SessionStat label="24h High" value={high24h} />
        <SessionStat label="24h Low" value={low24h} />
        <SessionStat label="24h Vol BTC" value={volumeBase} />
        <SessionStat label="24h Vol USDC" value={formatHeaderCompactUsd(derived.volume24h)} />
      </dl>
    </section>
  );
}

export function MobileChartDetail({
  symbol,
  displayName,
  isSpot,
  price,
  tradeAsset,
  priceError = false,
  onBack,
  onOpenMarketPicker,
  onOpenMenu,
  onRetryPrice,
}: MobileChartDetailProps) {
  const [watched, setWatched] = useState(false);

  const upperSymbol = symbol.toUpperCase();
  const mid = useLiveMidPrice(symbol);
  const upperMid = useLiveMidPrice(upperSymbol, isSpot && upperSymbol !== symbol);
  const ctx = useLiveAssetCtx(isSpot ? "" : symbol);
  const wsMid = mid ?? upperMid;
  const livePrice = useMemo(
    () => resolveLivePrice({ wsMid, tradeMarkPx: tradeAsset?.markPx, quote: price.quote }),
    [wsMid, tradeAsset?.markPx, price.quote],
  );
  const derived = deriveMarketHeaderValues({
    isSpot,
    livePrice,
    price,
    tradeAsset,
    ctx: isSpot ? undefined : ctx,
  });

  return (
    <>
      <MobileBackHeader
        topBar
        back="glass"
        onBack={onBack}
        titleClassName="flex min-w-0 items-center"
        className="bg-(--surface-fill)"
        title={
          <button
            type="button"
            aria-label="Select market"
            onClick={onOpenMarketPicker}
            className="focus-ring press hit-area flex h-(--control-h) min-w-0 items-center gap-1 rounded-full px-2 text-left"
          >
            <span className="truncate type-control font-semibold">{displayName}</span>
            {upperSymbol !== displayName.toUpperCase() && (
              <span className="shrink-0 truncate type-label text-muted-foreground">{symbol}</span>
            )}
            <ChevronDown
              className="size-icon-sm shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </button>
        }
        actions={
          <>
            <MobileGlassIconButton
              label={watched ? "Remove from watchlist" : "Add to watchlist"}
              icon={Star}
              size="secondary"
              pressed={watched}
              filled={watched}
              onClick={() => {
                setWatched((current) => !current);
              }}
            />

            <MobileGlassIconButton label="Alerts" icon={BellPlus} size="secondary" to="/alerts" />

            <MobileGlassIconButton
              label="More"
              icon={Ellipsis}
              size="secondary"
              onClick={onOpenMenu}
            />
          </>
        }
      />

      <MarketSessionSection
        price={price}
        derived={derived}
        priceError={priceError}
        onRetryPrice={onRetryPrice}
      />
    </>
  );
}
