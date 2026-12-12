import { useMemo } from "react";
import type { AggregatedMarket } from "@0xsignal/shared";
import { CandlestickChart, ChevronDown, Settings2 } from "lucide-react";
import { cn } from "cn";

import { MobileGlassIconButton } from "@/components/mobile/mobile-glass-icon-button";
import type { MarketPrice } from "@/services/api";
import { useLiveMidPrice } from "@/features/trade/hooks/use-all-mids";
import { useLiveAssetCtx } from "@/features/trade/hooks/use-live-asset-ctx";

import {
  deriveMarketHeaderValues,
  formatHeaderSignedPercent,
  resolveLivePrice,
} from "../components/market-header-values";

interface MobileMarketHeaderProps {
  readonly symbol: string;
  readonly displayName: string;
  readonly isSpot: boolean;
  readonly price: MarketPrice;
  readonly tradeAsset: AggregatedMarket | undefined;
  readonly priceError?: boolean | undefined;
  readonly onOpenMarketPicker: () => void;
  readonly onOpenIndicators: () => void;
  readonly onOpenChartDetail: () => void;
  readonly onRetryPrice?: (() => void) | undefined;
}

export function MobileMarketHeader({
  symbol,
  displayName,
  isSpot,
  price,
  tradeAsset,
  priceError = false,
  onOpenMarketPicker,
  onOpenIndicators,
  onOpenChartDetail,
  onRetryPrice,
}: MobileMarketHeaderProps) {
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

  const changeTone =
    derived.change24hPct === null
      ? "text-muted-foreground"
      : derived.change24hPct >= 0
        ? "text-gain"
        : "text-loss";

  return (
    <header
      data-mobile-top-bar
      className="sticky top-0 z-(--z-bar) flex h-[56px] min-w-0 shrink-0 items-center gap-2 border-b border-border/50 bg-(--surface-fill)"
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <button
          type="button"
          aria-label="Select market"
          onClick={onOpenMarketPicker}
          className="focus-ring press hit-area flex h-(--control-h) min-w-0 items-center gap-1 rounded-full px-2 text-left"
        >
          <span className="min-w-0 truncate type-control font-semibold">{displayName}</span>
          {upperSymbol !== displayName.toUpperCase() && (
            <span className="shrink-0 truncate type-label text-muted-foreground">{symbol}</span>
          )}
          <ChevronDown className="size-icon-sm shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>

        {priceError ? (
          <div role="alert" className="flex min-w-0 items-center gap-1">
            <span className="truncate type-label text-muted-foreground">
              Couldn&apos;t load the price.
            </span>
            {onRetryPrice !== undefined && (
              <button
                type="button"
                onClick={onRetryPrice}
                className="focus-ring press hit-area inline-flex h-(--control-h) shrink-0 items-center px-1 type-label font-semibold text-info"
              >
                Retry
              </button>
            )}
          </div>
        ) : (
          <span
            data-mobile-change
            className={cn("shrink-0 type-data font-semibold tabular-nums", changeTone)}
          >
            {formatHeaderSignedPercent(derived.change24hPct)}
          </span>
        )}
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-[8px]">
        <MobileGlassIconButton
          label="Indicators"
          icon={Settings2}
          size="primary"
          onClick={onOpenIndicators}
        />
        <MobileGlassIconButton
          label="Chart detail"
          icon={CandlestickChart}
          size="primary"
          onClick={onOpenChartDetail}
        />
      </div>
    </header>
  );
}
