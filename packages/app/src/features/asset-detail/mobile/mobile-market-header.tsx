import { useMemo } from "react";
import type { AggregatedMarket } from "@0xsignal/shared";
import { CandlestickChart, Settings2 } from "lucide-react";
import { cn } from "cn";

import { MobileGlassIconButton } from "@/components/mobile/mobile-glass-icon-button";
import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { useLiveMidPrice } from "@/features/trade/hooks/use-all-mids";
import { useLiveAssetCtx } from "@/features/trade/hooks/use-live-asset-ctx";
import { marketPairLabel } from "@/features/trade/utils/display-symbol";
import { useLightRef } from "@/lib/light/use-light-ref";
import type { MarketPrice } from "@/services/api";

import {
  deriveMarketHeaderValues,
  formatHeaderSignedPercent,
  resolveLivePrice,
} from "../components/market-header-values";
import { CAPSULE_CLASS, MarketSelectorButton } from "./market-selector-button";

/* The frame stays transparent: the selector, the readout and each action are their own pill on
   the shared glass recipe, so all of them track the global material dials instead of a bar copy. */
const HEADER_CLASS =
  "sticky top-0 z-(--z-bar) flex h-[56px] min-w-0 shrink-0 items-center gap-(--control-gap)";
const MARKET_GROUP_CLASS = "flex min-w-0 flex-1 items-center gap-(--space-1)";
const SYMBOL_GROUP_CLASS = "flex shrink-0 items-center gap-(--control-gap)";
/** The readout is glass like the selector, so the number carries the same pill silhouette. */
const CHANGE_PILL = surfaceAttrs({ role: "pill" });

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
  const lightRef = useLightRef();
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
  const marketLabel = marketPairLabel(tradeAsset, displayName);

  const changeTone =
    derived.change24hPct === null
      ? "text-muted-foreground"
      : derived.change24hPct >= 0
        ? "text-gain"
        : "text-loss";

  return (
    <header data-mobile-top-bar className={HEADER_CLASS}>
      <div className={MARKET_GROUP_CLASS}>
        <MarketSelectorButton label={marketLabel} onOpen={onOpenMarketPicker} />

        {priceError ? (
          <div role="alert" className="flex min-w-0 items-center gap-(--space-1)">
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
            {...CHANGE_PILL}
            ref={lightRef}
            data-mobile-change
            data-shape="capsule"
            className={cn(
              CAPSULE_CLASS,
              "type-data font-semibold tabular-nums whitespace-nowrap",
              changeTone,
            )}
          >
            {formatHeaderSignedPercent(derived.change24hPct)}
          </span>
        )}
      </div>

      <div className={SYMBOL_GROUP_CLASS}>
        <MobileGlassIconButton label="Indicators" icon={Settings2} onClick={onOpenIndicators} />
        <MobileGlassIconButton
          label="Chart detail"
          icon={CandlestickChart}
          onClick={onOpenChartDetail}
        />
      </div>

      <div
        data-top-bar-edge
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -bottom-3 h-3 opacity-40 [background-image:var(--scroll-edge-fill)] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
    </header>
  );
}
