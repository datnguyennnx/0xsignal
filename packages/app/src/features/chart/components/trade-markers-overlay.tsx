import { useState, useEffect, useEffectEvent, useMemo } from "react";
import type { CSSProperties } from "react";
import type { IChartApi, ISeriesApi } from "lightweight-charts";
import type { ChartDataPoint } from "@0xsignal/shared";
import { getRootFontSizePx, subscribeRootFontSize } from "@/core/utils/rem";
import { useStableMemo } from "@/lib/use-stable-memo";
import {
  getMarkerMetrics,
  groupMarkersByCandle,
  type LogicalTradeMarker,
} from "@/features/trade/utils/trade-markers";
import {
  buildPoints,
  candleMapKey,
  type OverlayPoint,
  type TooltipPlacement,
} from "./trade-markers-overlay-logic";

interface TradeMarkersOverlayProps {
  chart: IChartApi | null;
  series: ISeriesApi<"Candlestick"> | null;
  markers: readonly LogicalTradeMarker[];
  candles: readonly ChartDataPoint[];
}

const TOOLTIP_PLACEMENT_CLASS: Record<TooltipPlacement, string> = {
  above: "-translate-x-1/2 -translate-y-full",
  right: "-translate-y-1/2",
  left: "-translate-x-full -translate-y-1/2",
};

/** Candle lookup by bucket time, rebuilt only when the bar shape key changes. */
function buildCandleMap(candles: readonly ChartDataPoint[]): Map<number, ChartDataPoint> {
  const map = new Map<number, ChartDataPoint>();
  for (let i = 0; i < candles.length; i++) {
    map.set(candles[i].time, candles[i]);
  }
  return map;
}

const pointsEqual = (a: readonly OverlayPoint[], b: readonly OverlayPoint[]): boolean => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const left = a[i];
    const right = b[i];
    if (
      left.key !== right.key ||
      left.x !== right.x ||
      left.y !== right.y ||
      left.side !== right.side ||
      left.role !== right.role ||
      left.tooltip !== right.tooltip ||
      left.isOverflow !== right.isOverflow ||
      left.overflowCount !== right.overflowCount ||
      left.tipX !== right.tipX ||
      left.tipY !== right.tipY ||
      left.tipPlacement !== right.tipPlacement
    )
      return false;
  }
  return true;
};

export function TradeMarkersOverlay({ chart, series, markers, candles }: TradeMarkersOverlayProps) {
  const [points, setPoints] = useState<OverlayPoint[]>([]);
  const [hovered, setHovered] = useState<OverlayPoint | null>(null);

  // Root font size is fluid (16px → 24px); re-read it when the viewport changes
  // so the bubble/tooltip geometry scales with the rest of the UI.
  const [rootFontSizePx, setRootFontSizePx] = useState(getRootFontSizePx);
  useEffect(() => {
    const unsubscribe = subscribeRootFontSize(() => {
      setRootFontSizePx(getRootFontSizePx());
    });
    return unsubscribe;
  }, []);
  const metrics = useMemo(() => getMarkerMetrics(rootFontSizePx), [rootFontSizePx]);
  const markerSizeStyle = useMemo<CSSProperties>(
    () =>
      ({
        width: metrics.markerDiameter,
        height: metrics.markerDiameter,
        "--hl-marker-size": `${metrics.markerDiameter}px`,
      }) as CSSProperties,
    [metrics],
  );

  // Rebuilt only when the bar shape moves; an identity-only tick reuses the map.
  const candleKey = candleMapKey(candles);
  const candleMap = useStableMemo(buildCandleMap, candleKey, candles);

  // Grouping is pure marker data; viewport events must not redo it.
  const groups = useMemo(() => groupMarkersByCandle(markers), [markers]);

  const redrawMarkers = useEffectEvent(() => {
    if (chart === null || series === null) return;
    const result = buildPoints(chart, series, groups, candleMap, metrics);
    setPoints((previous) => (pointsEqual(previous, result) ? previous : result));
  });

  // Redraw on data change + subscribe to viewport/size events.
  useEffect(() => {
    if (chart === null || series === null) return () => {};

    let disposed = false;
    let frame = 0;

    // Three timeScale events fire per pan/zoom gesture; fold them into one
    // recompute per painted frame.
    const scheduleRecalc = () => {
      if (disposed || frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!disposed) redrawMarkers();
      });
    };

    const ts = chart.timeScale();
    ts.subscribeVisibleTimeRangeChange(scheduleRecalc);
    ts.subscribeVisibleLogicalRangeChange(scheduleRecalc);
    ts.subscribeSizeChange(scheduleRecalc);

    // Place the first point set on the next painted frame as well, so a burst of
    // viewport events during mount still collapses into a single recompute.
    scheduleRecalc();

    return () => {
      disposed = true;
      if (frame !== 0) cancelAnimationFrame(frame);
      ts.unsubscribeVisibleTimeRangeChange(scheduleRecalc);
      ts.unsubscribeVisibleLogicalRangeChange(scheduleRecalc);
      ts.unsubscribeSizeChange(scheduleRecalc);
    };
  }, [chart, series]);

  // Derive tooltip from the live point set: hide if the hovered marker is gone,
  // and follow its current geometry while the viewport moves.
  const visibleHovered =
    hovered === null ? null : (points.find((p) => p.key === hovered.key) ?? null);

  if (points.length === 0) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-10" aria-hidden="true">
      {points.map((p) => (
        <div
          key={p.key}
          className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: p.x, top: p.y }}
          onMouseEnter={() => {
            setHovered(p);
          }}
          onMouseLeave={() => {
            setHovered(null);
          }}
        >
          {p.isOverflow === true ? (
            <div className="hl-trade-marker hl-trade-marker--overflow" style={markerSizeStyle}>
              +{p.overflowCount}
            </div>
          ) : (
            <div
              className={
                "hl-trade-marker" +
                (p.side === "buy" ? " hl-trade-marker--buy" : " hl-trade-marker--sell")
              }
              style={markerSizeStyle}
            >
              {p.side === "buy" ? "B" : "S"}
            </div>
          )}
        </div>
      ))}

      {visibleHovered && (
        <div
          className={
            "hl-trade-tooltip absolute! " + TOOLTIP_PLACEMENT_CLASS[visibleHovered.tipPlacement]
          }
          style={{ left: visibleHovered.tipX, top: visibleHovered.tipY }}
        >
          {visibleHovered.tooltip}
        </div>
      )}
    </div>
  );
}
