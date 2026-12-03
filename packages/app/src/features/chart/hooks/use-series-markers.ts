import { useEffect, useMemo, useRef } from "react";
import {
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type SeriesMarker,
  type Time,
} from "lightweight-charts";

import type { LogicalTradeMarker } from "@/features/trade/utils/trade-markers";
import { entryMarkersToSeriesMarkers, type EntrySeriesMarker } from "../lib/series-markers";

/** The slice of the v5 plugin the controller drives. */
export interface SeriesMarkersPlugin {
  setMarkers: (markers: SeriesMarker<Time>[]) => void;
  detach: () => void;
}

export type SeriesMarkersAttach = (initial: readonly EntrySeriesMarker[]) => SeriesMarkersPlugin;

export interface SeriesMarkersController {
  setMarkers: (markers: readonly EntrySeriesMarker[]) => void;
  detach: () => void;
}

/**
 * Owns one plugin instance per series. The initial payload goes through the
 * factory so mounting never costs a second `setMarkers`, and a repeat of the
 * payload already applied is dropped to keep theme/data ticks off the canvas.
 */
export function createSeriesMarkersController(
  attach: SeriesMarkersAttach,
  initial: readonly EntrySeriesMarker[],
): SeriesMarkersController {
  const plugin = attach(initial);
  let applied = initial;

  return {
    setMarkers(markers) {
      if (markers === applied) return;
      plugin.setMarkers([...markers]);
      applied = markers;
    },
    detach() {
      plugin.detach();
    },
  };
}

const attachToSeries =
  (series: ISeriesApi<"Candlestick">): SeriesMarkersAttach =>
  (initial) =>
    createSeriesMarkers(series, [...initial], { autoScale: false });

/**
 * Entry arrows are native series markers; fills and exits stay in the HTML
 * overlay. The plugin belongs to the candlestick series, which the engine only
 * swaps when it rebuilds the chart, so markers follow interval/data updates
 * through `setMarkers` without re-attaching.
 */
export function useSeriesMarkers(
  chart: IChartApi | null,
  series: ISeriesApi<"Candlestick"> | null,
  markers: readonly LogicalTradeMarker[],
  themeColors: Record<string, string>,
  loadedCandleTimes: ReadonlySet<number>,
): void {
  const payload = useMemo(
    () =>
      entryMarkersToSeriesMarkers(
        markers,
        { up: themeColors["--data-up"], down: themeColors["--data-down"] },
        loadedCandleTimes,
      ),
    [markers, themeColors, loadedCandleTimes],
  );

  const payloadRef = useRef(payload);
  const controllerRef = useRef<SeriesMarkersController | null>(null);

  useEffect(() => {
    payloadRef.current = payload;
  }, [payload]);

  useEffect(() => {
    const attached =
      chart !== null && series !== null
        ? createSeriesMarkersController(attachToSeries(series), payloadRef.current)
        : null;
    controllerRef.current = attached;

    return () => {
      if (controllerRef.current === attached) controllerRef.current = null;
      if (chart === null || attached === null) return;
      // A destroyed chart keeps no panes, and its removal took the markers with it.
      if (chart.panes().length === 0) return;
      attached.detach();
    };
  }, [chart, series]);

  useEffect(() => {
    controllerRef.current?.setMarkers(payload);
  }, [payload]);
}
