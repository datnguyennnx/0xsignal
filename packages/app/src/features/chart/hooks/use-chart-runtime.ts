import type { RefObject } from "react";
import type { ActiveIndicator, ChartDataPoint } from "@0xsignal/shared";
import { useAppStore } from "@/stores/use-app-store";
import { CHART_CANDLE_LIMIT } from "@/core/utils/instrument";
import { useHyperliquidMeta } from "@/features/trade/hooks/use-hyperliquid-meta";
import { usePriceFormat } from "./use-price-format";
import { useChartEngine } from "./use-chart-engine";
import { useChartData } from "./use-chart-data";
import { useIndicatorOverlay } from "./use-indicator-overlay";
import type { IndicatorRenderEntry } from "../utils/indicator-data";

interface UseChartRuntimeParams {
  containerRef: RefObject<HTMLDivElement | null>;
  symbol: string;
  interval: string;
  candles: ChartDataPoint[];
  hasMore: boolean;
  onLoadMore: () => Promise<void>;
  onCrosshairMove: (candle: ChartDataPoint | null) => void;
  onPriceClick?: ((price: number) => void) | undefined;
  activeIndicators: ActiveIndicator[];
  indicatorData: Map<string, IndicatorRenderEntry>;
}

export function useChartRuntime({
  containerRef,
  symbol,
  interval,
  candles,
  hasMore,
  onLoadMore,
  onCrosshairMove,
  onPriceClick,
  activeIndicators,
  indicatorData,
}: UseChartRuntimeParams) {
  const theme = useAppStore((s) => s.theme);
  const systemTheme = useAppStore((s) => s.systemTheme);
  const isDark = (theme === "system" ? systemTheme : theme) === "dark";
  const { getPrecision } = useHyperliquidMeta();
  const precision = getPrecision(symbol);
  const priceFormat = usePriceFormat(precision.pxDecimals);

  const { chart, candlestickSeries, volumeSeries } = useChartEngine({
    containerRef,
    isDark,
    priceFormat,
    onCrosshairMove,
    onPriceClick,
    onLoadMore,
    hasMore,
  });

  useChartData({
    data: candles,
    isDark,
    candlestickSeries,
    volumeSeries,
    chart,
    visibleCandles: CHART_CANDLE_LIMIT,
    resetKey: interval,
  });

  useIndicatorOverlay({
    chart,
    mainSeries: candlestickSeries,
    activeIndicators,
    indicatorData,
  });

  return { chart, candlestickSeries, volumeSeries };
}
