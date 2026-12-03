import { useRef, useCallback, useMemo } from "react";
import type { ChartDataPoint } from "@0xsignal/shared";

import { useIndicators } from "../hooks/use-indicators";
import { useChartFeed } from "../hooks/use-chart-feed";
import { useChartRuntime } from "../hooks/use-chart-runtime";
import { useChartFullscreen } from "../hooks/use-chart-fullscreen";
import { HoverProvider, useHoverActions } from "../contexts/hover-context";
import {
  alertLevelsToPriceLines,
  usePriceLines,
  type AlertPriceLevel,
  type ChartPriceLine,
} from "../lib/price-lines";
import { useChartTheme } from "../lib/theme-store";
import { useSeriesMarkers } from "../hooks/use-series-markers";
import { ChartCanvas } from "./chart-canvas";
import { ChartPanel } from "./chart-panel";
import { isEntryTradeMarker, type LogicalTradeMarker } from "@/features/trade/utils/trade-markers";
import { useStableMemo } from "@/lib/use-stable-memo";

interface TradingChartProps {
  symbol: string;
  interval: string;
  onIntervalChange: (interval: string) => void;
  priceLines?: readonly ChartPriceLine[] | undefined;
  /** Armed alert levels; the five nearest the last close are drawn. */
  alertLevels?: readonly AlertPriceLevel[] | undefined;
  onPriceClick?: ((price: number) => void) | undefined;
  /** Fills to draw; omit for the viewer's own feed. */
  markers?: readonly LogicalTradeMarker[] | undefined;
  alertCount?: number | undefined;
  /** The chart supplies its last close, the only price it owns. */
  onOpenAlert?: ((price: number | null) => void) | undefined;
}

/** Only the bar shape matters: a price tick inside the same window keeps the set reusable. */
const candleBucketKey = (candles: readonly ChartDataPoint[]): string => {
  const first = candles[0];
  const last = candles.at(-1);
  return first === undefined || last === undefined
    ? "0"
    : `${candles.length}:${first.time}:${last.time}`;
};

const toCandleTimeSet = (candles: readonly ChartDataPoint[]): Set<number> =>
  new Set(candles.map((candle) => candle.time));

const TradingChartInner = ({
  symbol,
  interval,
  onIntervalChange,
  priceLines,
  alertLevels,
  onPriceClick,
  markers: markersOverride,
  alertCount,
  onOpenAlert,
}: TradingChartProps) => {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const { panelRef, isFullscreen, isFallbackFullscreen, toggleFullscreen, handleIntervalChange } =
    useChartFullscreen({ interval, onIntervalChange });
  const { setHoveredCandle } = useHoverActions();

  const {
    candles,
    isLoading,
    hasMoreCandles,
    handleLoadMore,
    markers: feedMarkers,
    candleError,
    retryCandles,
  } = useChartFeed({ symbol, interval, fillsEnabled: markersOverride === undefined });

  const markers = markersOverride ?? feedMarkers;

  const {
    activeIndicators,
    indicatorData,
    handleAddIndicator,
    handleRemoveIndicator,
    handleResetAll,
    hasActiveOverlays,
  } = useIndicators({ data: candles ?? [] });

  const { chart, candlestickSeries } = useChartRuntime({
    containerRef: chartContainerRef,
    symbol,
    interval,
    candles: candles ?? [],
    hasMore: hasMoreCandles,
    onLoadMore: handleLoadMore,
    onCrosshairMove: setHoveredCandle,
    onPriceClick,
    activeIndicators,
    indicatorData,
  });

  const lastPrice = candles?.at(-1)?.close;
  const alertPriceLines = useMemo(
    () => alertLevelsToPriceLines(alertLevels, lastPrice),
    [alertLevels, lastPrice],
  );

  const handleOpenAlert = useCallback(() => {
    onOpenAlert?.(lastPrice ?? null);
  }, [onOpenAlert, lastPrice]);

  const chartTheme = useChartTheme();
  const entryMarkers = useMemo(
    () => markers.filter((marker) => isEntryTradeMarker(marker)),
    [markers],
  );
  const bars = candles ?? [];
  const loadedCandleTimes = useStableMemo(toCandleTimeSet, candleBucketKey(bars), bars);

  usePriceLines(chart, candlestickSeries, priceLines);
  usePriceLines(chart, candlestickSeries, alertPriceLines);
  useSeriesMarkers(chart, candlestickSeries, entryMarkers, chartTheme.colors, loadedCandleTimes);

  const chartContent = (
    <ChartCanvas
      chart={chart}
      candlestickSeries={candlestickSeries}
      candles={candles ?? []}
      isLoading={isLoading}
      loadError={candleError !== null}
      onRetry={retryCandles}
      markers={markers}
      interval={interval}
      onIntervalChange={handleIntervalChange}
      activeIndicators={activeIndicators}
      onAddIndicator={handleAddIndicator}
      onRemoveIndicator={handleRemoveIndicator}
      onResetAll={handleResetAll}
      hasActiveOverlays={hasActiveOverlays}
      isFullscreen={isFullscreen}
      onToggleFullscreen={toggleFullscreen}
      chartContainerRef={chartContainerRef}
      alertCount={alertCount}
      onOpenAlert={onOpenAlert === undefined ? undefined : handleOpenAlert}
    />
  );

  // One tree for both modes: a fullscreen remount would orphan the chart instance.
  return (
    <ChartPanel
      panelRef={panelRef}
      isFullscreen={isFullscreen}
      isFallbackFullscreen={isFallbackFullscreen}
    >
      {chartContent}
    </ChartPanel>
  );
};

const TradingChartComponent = (props: TradingChartProps) => {
  return (
    <HoverProvider>
      <TradingChartInner {...props} />
    </HoverProvider>
  );
};

export const TradingChart = TradingChartComponent;
