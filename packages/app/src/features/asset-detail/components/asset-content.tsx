import { useState, useMemo, memo, useLayoutEffect, useRef, useCallback } from "react";

import { Button } from "@/components/ui/button";
import type { MarketPrice } from "@/services/api";
import { DEFAULT_INTERVAL } from "@/features/chart/utils/constants";
import { TradeDropdown } from "@/features/trade/components/trade-dropdown";
import { useMidPrice } from "@/features/trade/hooks/use-all-mids";
import { useHyperliquidSymbolLogo } from "@/features/trade/hooks/use-hyperliquid-symbol-logo";
import { useTradeAnnotation } from "@/features/trade/hooks/use-trade-annotation";
import { useTradeList, type TradeListData } from "@/features/trade/hooks/use-trade-list";
import { useAssetCtx } from "@/stores/use-market-data-store";
import { deriveMarketHeaderValues } from "./market-header-values";
import { AssetTradingGrid } from "./asset-trading-grid";
import { MarketTerminalHeader } from "./market-terminal-header";
import { MetricItem } from "./metric-item";
import { useFundingCountdown, useNextFundingTime } from "../hooks/use-funding-countdown";

const isNonEmpty = (value: string | null | undefined): value is string =>
  typeof value === "string" && value !== "";

export interface AssetViewModel {
  readonly symbol: string;
  readonly price: MarketPrice;
}

interface AssetContentProps {
  readonly asset: AssetViewModel;
  readonly symbol: string;
  /** The ticker failed while the route still identifies the market, so only the price slot degrades. */
  readonly priceError?: boolean;
  readonly onRetryPrice?: (() => void) | undefined;
}

interface LiveMarketHeaderProps {
  readonly symbol: string;
  readonly isSpot: boolean;
  readonly price: MarketPrice;
  readonly tradeAsset: TradeListData["assets"][number] | undefined;
}

/**
 * Owns the 1s tick: only this leaf re-renders on the tick, so the header and its
 * six metric items keep their last render.
 */
const FundingCountdown = memo(function FundingCountdown({
  nextFundingMs,
}: {
  readonly nextFundingMs: number | null;
}) {
  return useFundingCountdown(nextFundingMs);
});

/**
 * The allMids ticks stop at this subtree: only the market metrics re-render,
 * never the grid, the chart or the dashboard below them.
 */
const LiveMarketHeader = memo(function LiveMarketHeader({
  symbol,
  isSpot,
  price,
  tradeAsset,
}: LiveMarketHeaderProps) {
  // Scalar selectors: an unrelated coin's tick never re-renders this header.
  const upperSymbol = symbol.toUpperCase();
  const mid = useMidPrice(symbol);
  const upperMid = useMidPrice(upperSymbol, isSpot && upperSymbol !== symbol);
  const wsMid = mid ?? upperMid;

  const quote = price.quote ?? null;
  const ctx = useAssetCtx(isSpot ? "" : symbol);
  const nextFundingMs = useNextFundingTime(isSpot ? "" : symbol);
  const livePrice = useMemo(() => {
    if (wsMid !== undefined && wsMid > 0) return wsMid;
    // Aggregated markets list — spot prices from spotMetaAndAssetCtxs
    //    This is the authoritative source for spot mark prices when WebSocket
    //    hasn't delivered data yet (cold load) or allMids doesn't include spot pairs.
    if (isNonEmpty(tradeAsset?.markPx)) return Number(tradeAsset.markPx);
    // REST API ticker (last resort). `null` is absence; `0` is a real zero quote.
    if (quote === null) return null;
    return quote.markPx !== null && quote.markPx !== 0 ? quote.markPx : quote.price;
  }, [wsMid, quote, tradeAsset]);

  const derived = deriveMarketHeaderValues({
    isSpot,
    livePrice,
    price,
    tradeAsset,
    ctx: isSpot ? undefined : ctx,
  });

  // No quote is not a zero price: absence keeps the neutral "--", while a real
  // zero quote flows through and renders "$0.00". The same metrics and the same
  // flex-wrap slots render here so the row keeps its height until the first tick.
  if (derived.markPrice === null) {
    return (
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <MetricItem label={isSpot ? "Price" : "Mark"} value="--" />
        {!isSpot && <MetricItem label="Oracle" value="--" />}
        <MetricItem label="24h Change" value="--" />
        <MetricItem label="24h Volume" value="--" />
        {!isSpot && <MetricItem label="Open Interest" value="--" />}
        {!isSpot && <MetricItem label="Funding / Countdown" value="--" />}
      </div>
    );
  }

  return (
    <MarketTerminalHeader
      markPrice={derived.markPrice}
      oraclePrice={derived.oraclePrice}
      change24hAbs={derived.change24hAbs}
      change24hPct={derived.change24hPct}
      volume24h={derived.volume24h}
      openInterest={derived.openInterest}
      fundingRate={derived.fundingRate}
      fundingCountdown={<FundingCountdown nextFundingMs={nextFundingMs} />}
      marketType={derived.marketType}
      marketCap={derived.marketCap}
      contractAddress={derived.contractAddress}
    />
  );
});

const TradingGrid = memo(AssetTradingGrid);

function PriceHeaderError({
  isSpot,
  onRetry,
}: {
  readonly isSpot: boolean;
  readonly onRetry: (() => void) | undefined;
}) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <MetricItem label={isSpot ? "Price" : "Mark"} value="--" />
      <span className="type-label text-muted-foreground">Couldn&apos;t load the price.</span>
      {onRetry !== undefined && (
        <Button variant="outline" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export const AssetContent = memo(function AssetContent({
  asset,
  symbol,
  priceError = false,
  onRetryPrice,
}: AssetContentProps) {
  const price = asset.price;
  const isSpot = symbol.includes("/");

  // The chart is keyed by symbol, so the interval lives here: a symbol switch
  // remounts the chart but keeps the interval the reader chose.
  const [interval, setChartInterval] = useState<string>(DEFAULT_INTERVAL);
  const handleIntervalChange = useCallback((newInterval: string) => {
    setChartInterval(newInterval);
  }, []);

  const regionRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  // The grid's fit pitch is the region minus the header block and the column gap
  // that follows it. The header height is content-derived (the metric row wraps and
  // the description line-clamps), so it cannot be declared in CSS. One shared
  // observer publishes it as `--trading-header-offset`: the canvas then derives its
  // row height without measuring itself, and no read seeds a React render — the
  // custom property is corrected before the first paint.
  useLayoutEffect(() => {
    const region = regionRef.current;
    const header = headerRef.current;
    if (region === null || header === null) return () => {};

    const publish = (headerHeight: number) => {
      const gapValue = getComputedStyle(region).rowGap;
      const gapPx = Number(gapValue.replace(/px$/, ""));
      const gap = Number.isFinite(gapPx) ? gapPx : 0;
      const next = `${headerHeight + gap}px`;
      // Writing the property re-enters layout; skip the no-op write so the loop settles.
      if (region.style.getPropertyValue("--trading-header-offset") === next) return;
      region.style.setProperty("--trading-header-offset", next);
    };

    const observer = new ResizeObserver((entries) => {
      const entry = entries.at(-1);
      if (entry !== undefined) publish(entry.contentRect.height);
    });
    observer.observe(header);
    return () => {
      observer.disconnect();
    };
  }, []);

  // `symbol` is the rawCoin from URL (perp: "BTC", spot: "PURR/USDC", HIP-3: "xyz:TSLA")
  // Intent-driven: only fetch markets when user interacts with trade dropdown (removes 166kB from critical path)
  const [marketsIntent, setMarketsIntent] = useState(false);
  // Not useAssetContext: it reads the whole allMids map, which would re-render this
  // subtree (and everything below it) on every WebSocket message.
  const { data: annotation } = useTradeAnnotation(isSpot ? "" : symbol);
  const { data: logoUrl } = useHyperliquidSymbolLogo(symbol);
  const { data: tradeList } = useTradeList(marketsIntent);
  const annotationName = annotation?.displayName;
  const displayName = isNonEmpty(annotationName) ? annotationName : symbol.toUpperCase();
  const description = annotation?.description;

  const tradeAsset = useMemo(
    () => tradeList?.assets.find((a) => a.rawCoin.toLowerCase() === symbol.toLowerCase()),
    [tradeList, symbol],
  );
  const displaySymbol = tradeAsset?.displaySymbol;

  return (
    <div ref={regionRef} className="container-fluid flex flex-col min-h-(--trading-region-height)">
      <header ref={headerRef} className="container-query shrink-0">
        <div className="flex flex-wrap items-center w-full min-w-0 gap-x-2">
          <TradeDropdown
            currentSymbol={symbol}
            logoUrl={logoUrl ?? undefined}
            displaySymbol={displaySymbol}
            currentDisplayName={displayName}
            onPrefetchMarkets={() => {
              setMarketsIntent(true);
            }}
          />
          {priceError ? (
            <PriceHeaderError isSpot={isSpot} onRetry={onRetryPrice} />
          ) : (
            <LiveMarketHeader
              symbol={symbol}
              isSpot={isSpot}
              price={price}
              tradeAsset={tradeAsset}
            />
          )}
          {isNonEmpty(description) && (
            <p className="basis-full text-right type-label text-muted-foreground leading-relaxed line-clamp-2 @[80rem]:grow @[80rem]:basis-[clamp(18rem,20vw,26rem)] @[80rem]:min-w-[clamp(18rem,20vw,26rem)] @[80rem]:ml-6">
              {description}
            </p>
          )}
        </div>
      </header>

      <TradingGrid
        symbol={symbol}
        interval={interval}
        onIntervalChange={handleIntervalChange}
        markPrice={
          price.quote == null
            ? 0
            : price.quote.markPx !== null && price.quote.markPx !== 0
              ? price.quote.markPx
              : price.quote.price
        }
      />
    </div>
  );
});
