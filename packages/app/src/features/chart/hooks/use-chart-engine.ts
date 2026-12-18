import { useEffect, useRef, useCallback, useState } from "react";
import {
  createChart,
  ColorType,
  CandlestickSeries,
  HistogramSeries,
  CrosshairMode,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type MouseEventHandler,
  type Time,
} from "lightweight-charts";
import type { ChartDataPoint } from "@0xsignal/shared";
import { subscribeRootFontSize } from "@/core/utils/rem";
import { useFormFactor } from "@/lib/form-factor";
import { CHART_LOAD_MORE_UNLOCK_MS } from "@/lib/timing";
import { getVolumePaneHeight } from "../utils/constants";
import { getChartFontSize, getChartTheme, useChartTheme } from "../lib/chart-theme";

interface UseChartEngineProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  isDark: boolean;
  priceFormat: { minMove: number; formatter?: (price: number) => string };
  onCrosshairMove: (candle: ChartDataPoint | null) => void;
  onPriceClick?: ((price: number) => void) | undefined;
  onLoadMore?: () => Promise<void> | void;
  hasMore: boolean;
}

interface UseChartEngineResult {
  chart: IChartApi | null;
  candlestickSeries: ISeriesApi<"Candlestick"> | null;
  volumeSeries: ISeriesApi<"Histogram"> | null;
}

const LOAD_MORE_LEFT_BARS_THRESHOLD = 30;
const LOAD_MORE_LOGICAL_FROM_THRESHOLD = -5;
const LOAD_MORE_LEFT_MOVE_EPSILON = 0.01;
const PRICE_CLICK_THROTTLE_MS = 150;

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    (typeof value === "object" || typeof value === "function") &&
    value !== null &&
    "then" in value &&
    typeof value.then === "function"
  );
}

const sameCandle = (a: ChartDataPoint, b: ChartDataPoint): boolean =>
  a.time === b.time &&
  a.open === b.open &&
  a.high === b.high &&
  a.low === b.low &&
  a.close === b.close;

/**
 * Tap-to-inspect: the most recent candle whose range contains the price, else the
 * closest range. Pure so the touch path resolves a candle without chart geometry.
 */
export function selectCandleAtPrice(
  candles: readonly ChartDataPoint[],
  price: number,
): ChartDataPoint | null {
  if (!Number.isFinite(price)) return null;

  let nearest: ChartDataPoint | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (let index = candles.length - 1; index >= 0; index -= 1) {
    const candle = candles[index];
    if (candle === undefined) continue;
    if (price >= candle.low && price <= candle.high) return candle;

    const distance = price < candle.low ? candle.low - price : price - candle.high;
    if (distance < nearestDistance) {
      nearest = candle;
      nearestDistance = distance;
    }
  }

  return nearest;
}

type ChartOptions = NonNullable<Parameters<typeof createChart>[1]>;
type ChartFactory = (container: HTMLElement, options: ChartOptions) => IChartApi;

interface ManagedChart<T> {
  chart: IChartApi;
  value: T;
  remove: () => void;
}

/**
 * A chart owns a canvas and an autoSize observer the moment it is created. If
 * any synchronous construction step throws, React never receives the cleanup
 * that would remove it, so the chart has to be torn down at the throw site.
 */
export function createManagedChart<T>(
  container: HTMLElement,
  options: ChartOptions,
  build: (chart: IChartApi) => T,
  factory: ChartFactory = createChart,
): ManagedChart<T> {
  const chart = factory(container, options);
  try {
    return {
      chart,
      value: build(chart),
      remove: () => {
        chart.remove();
      },
    };
  } catch (error) {
    chart.remove();
    throw error;
  }
}

export const useChartEngine = ({
  containerRef,
  priceFormat,
  onCrosshairMove,
  onPriceClick,
  onLoadMore,
  hasMore,
}: UseChartEngineProps): UseChartEngineResult => {
  const theme = useChartTheme();
  const isMobile = useFormFactor() !== "expanded";
  const isMobileRef = useRef(isMobile);
  const [chartResult, setChartResult] = useState<UseChartEngineResult>({
    chart: null,
    candlestickSeries: null,
    volumeSeries: null,
  });
  const chartRef = useRef<IChartApi | null>(null);
  const candlestickSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const isLoadingMoreRef = useRef(false);
  const loadMoreCallbackRef = useRef(onLoadMore);
  const hasMoreRef = useRef(hasMore);
  const onCrosshairMoveRef = useRef(onCrosshairMove);
  const onPriceClickRef = useRef(onPriceClick);
  const hoveredCandleRef = useRef<ChartDataPoint | null>(null);
  const hasSeenLogicalRangeRef = useRef(false);
  const prevLogicalFromRef = useRef<number | null>(null);
  // The container can be remounted (e.g. fullscreen toggle) while the ref
  // object stays identical, so the actual element has to be tracked.
  const activeElementRef = useRef<HTMLDivElement | null>(null);
  const teardownRef = useRef<((resetResult: boolean) => void) | null>(null);

  useEffect(() => {
    loadMoreCallbackRef.current = onLoadMore;
    hasMoreRef.current = hasMore;
    onCrosshairMoveRef.current = onCrosshairMove;
    onPriceClickRef.current = onPriceClick;
  }, [onLoadMore, hasMore, onCrosshairMove, onPriceClick]);

  const priceFormatRef = useRef(priceFormat);
  useEffect(() => {
    priceFormatRef.current = priceFormat;
  }, [priceFormat]);

  const initChart = useCallback((container: HTMLDivElement): ((resetResult: boolean) => void) => {
    let unlockTimer: ReturnType<typeof setTimeout> | null = null;
    const initialTheme = getChartTheme();
    const colors = initialTheme.colors;
    const grid = colors["--data-grid"];
    const text = colors["--data-axis"];
    const crosshair = colors["--data-crosshair"];

    const options: ChartOptions = {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: text,
        fontSize: initialTheme.fontSize,
        panes: { separatorColor: grid, separatorHoverColor: grid, enableResize: true },
      },
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      timeScale: {
        timeVisible: true,
        secondsVisible: false,
        borderColor: grid,
        rightOffset: 12,
        barSpacing: 6,
        // LWC v5.1: auto-merge invisible data points when zoomed out
        enableConflation: true,
        conflationThresholdFactor: 2.0,
        precomputeConflationOnInit: false,
      },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        // Page scroll must win the vertical drag on mobile, or iOS Safari loses
        // the first ~5px of the gesture to the canvas.
        vertTouchDrag: !isMobileRef.current,
      },
      rightPriceScale: {
        borderColor: grid,
        scaleMargins: { top: 0.1, bottom: 0.2 },
        autoScale: true,
      },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: { width: 1, color: crosshair, style: LineStyle.LargeDashed },
        horzLine: { width: 1, color: crosshair, style: LineStyle.LargeDashed },
      },
    };

    const managed = createManagedChart(container, options, (chart) => {
      const candlestickSeries = chart.addSeries(CandlestickSeries, {
        upColor: colors["--gain"],
        downColor: colors["--loss"],
        borderVisible: false,
        wickUpColor: colors["--gain"],
        wickDownColor: colors["--loss"],
        priceFormat: {
          type: "custom" as const,
          minMove: priceFormatRef.current.minMove,
          formatter: priceFormatRef.current.formatter ?? ((value: number) => `${value}`),
        },
      });

      const volumeSeries = chart.addSeries(
        HistogramSeries,
        {
          color: colors["--data-volume"],
          priceFormat: { type: "volume" },
          lastValueVisible: false,
          priceLineVisible: false,
        },
        1,
      );

      const panes = chart.panes();
      if (panes.length > 1) panes[1].setHeight(getVolumePaneHeight());

      return { candlestickSeries, volumeSeries };
    });

    const { chart } = managed;
    const { candlestickSeries, volumeSeries } = managed.value;

    chartRef.current = chart;
    candlestickSeriesRef.current = candlestickSeries;
    volumeSeriesRef.current = volumeSeries;
    hasSeenLogicalRangeRef.current = false;
    prevLogicalFromRef.current = null;
    isLoadingMoreRef.current = false;
    hoveredCandleRef.current = null;

    setChartResult({ chart, candlestickSeries, volumeSeries });

    // Infinite scroll handler
    const handleVisibleRangeChange = (logicalRange: { from: number; to: number } | null): void => {
      if (!logicalRange) return;

      const prevFrom = prevLogicalFromRef.current;
      prevLogicalFromRef.current = logicalRange.from;

      if (!hasSeenLogicalRangeRef.current) {
        hasSeenLogicalRangeRef.current = true;
        return;
      }

      const movedLeft =
        typeof prevFrom === "number" && logicalRange.from < prevFrom - LOAD_MORE_LEFT_MOVE_EPSILON;
      if (!movedLeft) return;

      const barsInfo = candlestickSeriesRef.current?.barsInLogicalRange(logicalRange);
      const isNearLeftByBars =
        typeof barsInfo?.barsBefore === "number" &&
        barsInfo.barsBefore < LOAD_MORE_LEFT_BARS_THRESHOLD;
      const isNearLeftByLogical = logicalRange.from < LOAD_MORE_LOGICAL_FROM_THRESHOLD;

      if (!(isNearLeftByBars || isNearLeftByLogical)) return;
      if (!hasMoreRef.current || isLoadingMoreRef.current) return;

      isLoadingMoreRef.current = true;
      const loadResult = loadMoreCallbackRef.current?.();
      if (isPromiseLike(loadResult)) {
        void loadResult.finally(() => {
          isLoadingMoreRef.current = false;
        });
      } else {
        unlockTimer = setTimeout(() => {
          unlockTimer = null;
          isLoadingMoreRef.current = false;
        }, CHART_LOAD_MORE_UNLOCK_MS);
      }
    };

    chart.timeScale().subscribeVisibleLogicalRangeChange(handleVisibleRangeChange);

    // autoSize handles resize — no manual ResizeObserver (causes disposed errors).

    // The crosshair fires on every pointer move; publish only when the candle
    // under the pointer actually changes, so hover never re-renders needlessly.
    const publishHover = (next: ChartDataPoint | null): void => {
      const previous = hoveredCandleRef.current;
      if (previous === next) return;
      if (previous !== null && next !== null && sameCandle(previous, next)) return;
      hoveredCandleRef.current = next;
      onCrosshairMoveRef.current(next);
    };

    const handleCrosshairMove: MouseEventHandler<Time> = (param) => {
      const { time } = param;
      if (time === undefined || time === null || time === 0 || time === "") {
        publishHover(null);
        return;
      }
      const candleData = param.seriesData?.get(candlestickSeries);
      if (candleData === undefined || !("open" in candleData)) return;
      if (typeof time !== "number") return;
      publishHover({
        time,
        open: candleData.open,
        high: candleData.high,
        low: candleData.low,
        close: candleData.close,
        volume: 0,
      });
    };

    chart.subscribeCrosshairMove(handleCrosshairMove);

    // A click's y maps to a price on the candle series' scale; the throttle keeps
    // drags and double-clicks from opening more than one sheet.
    let lastPriceClickAt = 0;
    const handlePriceClick: MouseEventHandler<Time> = (param) => {
      const callback = onPriceClickRef.current;
      if (callback === undefined || param.point === undefined) return;
      const price = candlestickSeries.coordinateToPrice(param.point.y);
      if (price === null) return;

      const now = Date.now();
      if (now - lastPriceClickAt < PRICE_CLICK_THROTTLE_MS) return;
      lastPriceClickAt = now;
      callback(price);
    };

    chart.subscribeClick(handlePriceClick);

    return (resetResult: boolean) => {
      if (unlockTimer !== null) {
        clearTimeout(unlockTimer);
        unlockTimer = null;
      }
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(handleVisibleRangeChange);
      chart.unsubscribeCrosshairMove(handleCrosshairMove);
      chart.unsubscribeClick(handlePriceClick);
      managed.remove();
      chartRef.current = null;
      candlestickSeriesRef.current = null;
      volumeSeriesRef.current = null;
      hoveredCandleRef.current = null;
      isLoadingMoreRef.current = false;
      if (resetResult) setChartResult({ chart: null, candlestickSeries: null, volumeSeries: null });
    };
  }, []);

  // Keeps initChart's breakpoint read current and retunes a live chart when the
  // viewport crosses the breakpoint mid-session.
  useEffect(() => {
    isMobileRef.current = isMobile;
    chartRef.current?.applyOptions({ handleScroll: { vertTouchDrag: !isMobile } });
  }, [isMobile]);

  // Runs after every commit to notice a container element swap; the element
  // identity check gates the actual teardown and re-init work.
  useEffect(() => {
    const container = containerRef.current;
    if (container === activeElementRef.current) return;

    teardownRef.current?.(true);
    teardownRef.current = null;
    activeElementRef.current = container;

    if (container === null) return;
    teardownRef.current = initChart(container);
  });

  useEffect(() => {
    return () => {
      const teardown = teardownRef.current;
      teardownRef.current = null;
      activeElementRef.current = null;
      teardown?.(false);
    };
  }, []);

  // Handle dynamic price format updates without re-creating the chart
  useEffect(() => {
    if (!candlestickSeriesRef.current) return;
    candlestickSeriesRef.current.applyOptions({
      priceFormat: {
        type: "custom" as const,
        minMove: priceFormat.minMove,
        formatter: priceFormat.formatter ?? ((value: number) => `${value}`),
      },
    });
  }, [priceFormat]);

  useEffect(() => {
    return subscribeRootFontSize(() => {
      const chart = chartRef.current;
      if (chart === null) return;
      chart.applyOptions({ layout: { fontSize: getChartFontSize() } });
      // Pane height is rem-derived too, so it must follow the root scale.
      const panes = chart.panes();
      if (panes.length > 1) panes[1].setHeight(getVolumePaneHeight());
    });
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (chart === null) return;

    const colors = theme.colors;

    chart.applyOptions({
      layout: {
        textColor: colors["--data-axis"],
        fontSize: theme.fontSize,
        panes: {
          separatorColor: colors["--data-grid"],
          separatorHoverColor: colors["--data-grid"],
          enableResize: true,
        },
      },
      grid: {
        vertLines: { color: colors["--data-grid"] },
        horzLines: { color: colors["--data-grid"] },
      },
      timeScale: { borderColor: colors["--data-grid"] },
      rightPriceScale: { borderColor: colors["--data-grid"] },
      crosshair: {
        vertLine: { color: colors["--data-crosshair"] },
        horzLine: { color: colors["--data-crosshair"] },
      },
    });

    candlestickSeriesRef.current?.applyOptions({
      upColor: colors["--gain"],
      downColor: colors["--loss"],
      wickUpColor: colors["--gain"],
      wickDownColor: colors["--loss"],
    });

    volumeSeriesRef.current?.applyOptions({ color: colors["--data-volume"] });
  }, [theme]);

  return chartResult;
};
