import { useState } from "react";
import type { AggregatedMarket } from "@0xsignal/shared";
import { BellPlus, Star } from "lucide-react";

import { MobileGlassIconButton } from "@/components/mobile/mobile-glass-icon-button";
import { MobileBackHeader } from "@/components/mobile/mobile-back-header";
import { marketPairLabel } from "@/features/trade/utils/display-symbol";
import type { MarketPrice } from "@/services/api";

import { MarketSelectorButton } from "./market-selector-button";
import { MarketSessionSection } from "./mobile-market-session";

interface MobileChartDetailProps {
  readonly symbol: string;
  readonly displayName: string;
  readonly isSpot: boolean;
  readonly price: MarketPrice;
  readonly tradeAsset: AggregatedMarket | undefined;
  readonly priceError?: boolean | undefined;
  readonly onBack: () => void;
  readonly onOpenMarketPicker: () => void;
  readonly onRetryPrice?: (() => void) | undefined;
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
  onRetryPrice,
}: MobileChartDetailProps) {
  const [watched, setWatched] = useState(false);
  const marketLabel = marketPairLabel(tradeAsset, displayName);

  return (
    <>
      <MobileBackHeader
        topBar
        back="glass"
        onBack={onBack}
        className="border-b-0 bg-transparent"
        titleClassName="flex min-w-0 items-center"
        title={<MarketSelectorButton label={marketLabel} onOpen={onOpenMarketPicker} />}
        actions={
          <>
            <MobileGlassIconButton
              label={watched ? "Remove from watchlist" : "Add to watchlist"}
              icon={Star}
              pressed={watched}
              filled={watched}
              onClick={() => {
                setWatched((current) => !current);
              }}
            />
            <MobileGlassIconButton label="Alerts" icon={BellPlus} to="/alerts" />
          </>
        }
      />

      <MarketSessionSection
        symbol={symbol}
        isSpot={isSpot}
        price={price}
        tradeAsset={tradeAsset}
        priceError={priceError}
        onRetryPrice={onRetryPrice}
      />
    </>
  );
}
