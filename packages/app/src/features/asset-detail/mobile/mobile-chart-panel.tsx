import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChartDataPoint } from "@0xsignal/shared";
import { cn } from "cn";
import { subscribeRootFontSize } from "@/core/utils/rem";
import { useAlertLevels } from "@/features/asset-detail/hooks/use-alert-levels";
import { ChartCanvas } from "@/features/chart/components/chart-canvas";
import { TapSelectionContext } from "@/features/chart/contexts/tap-selection-context";
import { HoverProvider, useHoverActions } from "@/features/chart/contexts/hover-context";
import { useChartFeed } from "@/features/chart/hooks/use-chart-feed";
import { useChartFullscreen } from "@/features/chart/hooks/use-chart-fullscreen";
import { useChartRuntime } from "@/features/chart/hooks/use-chart-runtime";
import { useIndicators } from "@/features/chart/hooks/use-indicators";
import { selectCandleAtPrice } from "@/features/chart/hooks/use-chart-engine";
import { alertLevelsToPriceLines, usePriceLines } from "@/features/chart/lib/price-lines";
import { getVolumePaneHeight } from "@/features/chart/utils/constants";

import { IndicatorSheet } from "./indicator/indicator-sheet";
import { MobileChartToolbar } from "./mobile-chart-toolbar";

export type MobileChartMode = "root" | "detail";

interface MobileChartPanelProps {
  symbol: string;
  interval: string;
  onIntervalChange: (interval: string) => void;
  mode?: MobileChartMode | undefined;
  height?: "standard" | "focus" | undefined;
  indicatorSheetOpen?: boolean | undefined;
  onIndicatorSheetOpenChange?: ((open: boolean) => void) | undefined;
}

const COLLAPSED_VOLUME_PANE_HEIGHT = 30;

function MobileChartPanelInner({
  symbol,
  interval,
  onIntervalChange,
  mode,
  height,
  indicatorSheetOpen,
  onIndicatorSheetOpenChange,
}: MobileChartPanelProps) {
  const chartMode = mode ?? (height === "focus" ? "detail" : "root");
  const chartSymbol = symbol.toUpperCase();
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const { panelRef, isFullscreen, isFallbackFullscreen, toggleFullscreen, handleIntervalChange } =
    useChartFullscreen({ interval, onIntervalChange });
  const { setHoveredCandle } = useHoverActions();

  const { candles, isLoading, hasMoreCandles, handleLoadMore, markers, candleError, retryCandles } =
    useChartFeed({ symbol: chartSymbol, interval });
  const bars = useMemo(() => candles ?? [], [candles]);

  const {
    activeIndicators,
    indicatorData,
    handleAddIndicator,
    handleRemoveIndicator,
    handleResetAll,
    hasActiveOverlays,
  } = useIndicators({ data: bars });

  const [tappedCandle, setTappedCandle] = useState<ChartDataPoint | null>(null);
  const [isVolumeVisible, setIsVolumeVisible] = useState(true);
  const [internalIndicatorOpen, setInternalIndicatorOpen] = useState(false);
  const isIndicatorOpen = indicatorSheetOpen ?? internalIndicatorOpen;

  const handleIndicatorOpenChange = useCallback(
    (open: boolean) => {
      onIndicatorSheetOpenChange?.(open);
      if (indicatorSheetOpen === undefined) setInternalIndicatorOpen(open);
    },
    [indicatorSheetOpen, onIndicatorSheetOpenChange],
  );

  const { alertLevels } = useAlertLevels(chartSymbol);
  const lastPrice = bars.at(-1)?.close;

  // HUMAN-CHECK: a real finger tap must reach this handler through the chart's touch click path.
  const handlePriceClick = useCallback(
    (price: number) => {
      setTappedCandle(selectCandleAtPrice(bars, price));
    },
    [bars],
  );

  const { chart, candlestickSeries, volumeSeries } = useChartRuntime({
    containerRef: chartContainerRef,
    symbol: chartSymbol,
    interval,
    candles: bars,
    hasMore: hasMoreCandles,
    onLoadMore: handleLoadMore,
    onCrosshairMove: setHoveredCandle,
    onPriceClick: handlePriceClick,
    activeIndicators,
    indicatorData,
  });

  useEffect(() => {
    chart?.timeScale().applyOptions({ fixLeftEdge: true });
  }, [chart]);

  useEffect(() => {
    if (volumeSeries === null) return () => {};

    const syncVolume = (): void => {
      volumeSeries.applyOptions({ visible: isVolumeVisible });
      chart
        ?.panes()[1]
        ?.setHeight(isVolumeVisible ? getVolumePaneHeight() : COLLAPSED_VOLUME_PANE_HEIGHT);
    };

    syncVolume();
    if (isVolumeVisible) return () => {};
    return subscribeRootFontSize(syncVolume);
  }, [chart, volumeSeries, isVolumeVisible]);

  const toggleVolume = useCallback(() => {
    setIsVolumeVisible((visible) => !visible);
  }, []);

  const alertPriceLines = useMemo(
    () => alertLevelsToPriceLines(alertLevels, lastPrice),
    [alertLevels, lastPrice],
  );
  usePriceLines(chart, candlestickSeries, alertPriceLines);

  return (
    <div
      data-mobile-chart
      data-chart-mode={chartMode}
      data-chart-height={height ?? (chartMode === "detail" ? "focus" : "standard")}
      data-tap-inspect
      {...(isFallbackFullscreen
        ? { role: "dialog", "aria-modal": true, "aria-label": "Chart fullscreen" }
        : {})}
      className={cn(
        "relative isolate flex w-full min-w-0 flex-col overflow-hidden",
        chartMode === "detail" ? "h-full min-h-0" : "h-[40dvh] min-h-[15rem] max-h-[22.5rem]",
        isFallbackFullscreen && "fixed inset-0 z-(--z-overlay) h-auto min-h-0 max-h-none",
      )}
    >
      <MobileChartToolbar
        interval={interval}
        onIntervalChange={handleIntervalChange}
        volumeVisible={isVolumeVisible}
        onToggleVolume={toggleVolume}
      />

      <div
        ref={panelRef}
        data-chart-tap-surface
        className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col [&>.row-groups]:hidden">
          <TapSelectionContext value={tappedCandle}>
            <ChartCanvas
              chart={chart}
              candlestickSeries={candlestickSeries}
              candles={bars}
              isLoading={isLoading}
              loadError={candleError !== null}
              showOhlc={false}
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
            />
          </TapSelectionContext>
        </div>
      </div>

      <IndicatorSheet
        open={isIndicatorOpen}
        onOpenChange={handleIndicatorOpenChange}
        activeIndicators={activeIndicators}
        onAddIndicator={handleAddIndicator}
        onRemoveIndicator={handleRemoveIndicator}
      />
    </div>
  );
}

export function MobileChartPanel(props: MobileChartPanelProps) {
  return (
    <HoverProvider>
      <MobileChartPanelInner {...props} />
    </HoverProvider>
  );
}
