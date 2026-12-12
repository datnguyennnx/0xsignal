import type { RefObject } from "react";
import type { ActiveIndicator, ChartDataPoint, IndicatorConfig } from "@0xsignal/shared";
import type { IChartApi, ISeriesApi } from "lightweight-charts";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ChartHeader } from "./chart-header";
import { ChartControls } from "./chart-controls";
import { IndicatorChips } from "./indicator-chips";
import { ChartOhlcOverlay } from "./chart-ohlc-overlay";
import { TradeMarkersOverlay } from "./trade-markers-overlay";
import type { LogicalTradeMarker } from "@/features/trade/utils/trade-markers";

interface ChartCanvasProps {
  chart: IChartApi | null;
  candlestickSeries: ISeriesApi<"Candlestick"> | null;
  candles: ChartDataPoint[];
  isLoading?: boolean;
  loadError: boolean;
  showOhlc?: boolean | undefined;
  /** Reloads the failed history request. */
  onRetry?: (() => void) | undefined;
  markers: readonly LogicalTradeMarker[];
  interval: string;
  onIntervalChange: (interval: string) => void;
  activeIndicators: ActiveIndicator[];
  onAddIndicator: (config: IndicatorConfig, params?: Record<string, number>) => void;
  onRemoveIndicator: (id: string) => void;
  onResetAll: () => void;
  hasActiveOverlays: boolean;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  chartContainerRef: RefObject<HTMLDivElement | null>;
  alertCount?: number | undefined;
  onOpenAlert?: (() => void) | undefined;
}

export function ChartCanvas({
  chart,
  candlestickSeries,
  candles,
  isLoading = false,
  loadError,
  showOhlc = true,
  onRetry,
  markers,
  interval,
  onIntervalChange,
  activeIndicators,
  onAddIndicator,
  onRemoveIndicator,
  onResetAll,
  hasActiveOverlays,
  isFullscreen,
  onToggleFullscreen,
  chartContainerRef,
  alertCount,
  onOpenAlert,
}: ChartCanvasProps) {
  const hasCandles = candles.length > 0;

  return (
    <>
      <ChartHeader interval={interval} onIntervalChange={onIntervalChange}>
        <ChartControls
          activeIndicators={activeIndicators}
          onAddIndicator={onAddIndicator}
          onRemoveIndicator={onRemoveIndicator}
          hasActiveOverlays={hasActiveOverlays}
          onResetAll={onResetAll}
          isFullscreen={isFullscreen}
          onToggleFullscreen={onToggleFullscreen}
          alertCount={alertCount}
          onOpenAlert={onOpenAlert}
        />
      </ChartHeader>

      <div className="flex-1 min-h-0 relative overflow-hidden rounded-(--r-inner) [--r-outer:var(--radius-panel)] [--inset:var(--panel-pad)] [--r-inner:max(calc(var(--r-outer)_-_var(--inset)),var(--r-rect))]">
        <div
          ref={chartContainerRef}
          className={`absolute inset-0${hasCandles ? "" : " invisible"}`}
        />
        {hasCandles ? (
          <>
            <TradeMarkersOverlay
              chart={chart}
              series={candlestickSeries}
              markers={markers}
              candles={candles}
            />
            <div data-indicator-legend>
              <IndicatorChips indicators={activeIndicators} />
            </div>
            {showOhlc ? <ChartOhlcOverlay data={candles} /> : null}
          </>
        ) : isLoading ? (
          <output
            aria-live="polite"
            aria-busy="true"
            aria-label="Loading chart data"
            className="absolute inset-0 flex flex-col gap-3 p-2"
          >
            <Skeleton className="h-5 w-1/3 rounded-full" />
            <Skeleton className="flex-1 rounded-(--r-inner)" />
          </output>
        ) : loadError ? (
          <div role="alert" className="absolute inset-0">
            <ErrorState
              title="Couldn't load chart"
              description="The history request failed. Check your connection and try again."
              retryAction={onRetry}
              className="h-full min-h-0"
            />
          </div>
        ) : (
          <EmptyState title="No recent data" className="absolute inset-0 pointer-events-none" />
        )}
      </div>
    </>
  );
}
