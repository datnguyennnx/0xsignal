import type { SeriesMarker, UTCTimestamp } from "lightweight-charts";

import {
  isEntryTradeMarker,
  type EntryTradeMarker,
  type LogicalTradeMarker,
} from "@/features/trade/utils/trade-markers";
import { isUtcTimestamp } from "./time";

/** Native v5 marker payload: the only shape the series-markers plugin accepts. */
export type EntrySeriesMarker = SeriesMarker<UTCTimestamp>;

/** Canvas colours are read once per theme snapshot; CSS variables never reach the canvas. */
export interface EntryMarkerColors {
  up: string;
  down: string;
}

const POSITION: Record<EntryTradeMarker["side"], "aboveBar" | "belowBar"> = {
  long: "belowBar",
  short: "aboveBar",
};

const COLOR: Record<EntryTradeMarker["side"], keyof EntryMarkerColors> = {
  long: "up",
  short: "down",
};

/**
 * One arrow per candle per side: repeated entries in the same bucket collapse to
 * their side, which is all a bar-anchored marker can express. Only buckets that
 * exist in the loaded data survive, because v5 snaps an unknown time to the
 * nearest bar and would draw an arrow on a candle the trade never touched.
 */
export function entryMarkersToSeriesMarkers(
  markers: readonly LogicalTradeMarker[],
  colors: EntryMarkerColors,
  loadedCandleTimes: ReadonlySet<number>,
): EntrySeriesMarker[] {
  const seen = new Set<string>();
  const result: EntrySeriesMarker[] = [];

  for (const marker of markers) {
    if (!isEntryTradeMarker(marker)) continue;
    if (!isUtcTimestamp(marker.time) || !loadedCandleTimes.has(marker.time)) continue;

    const key = `${marker.time}:${marker.side}`;
    if (seen.has(key)) continue;
    seen.add(key);

    result.push({
      time: marker.time,
      position: POSITION[marker.side],
      shape: "arrowDown",
      color: colors[COLOR[marker.side]],
      size: 1,
    });
  }

  // The plugin requires ascending time; equal buckets put the short above the
  // long so the order never depends on the caller's marker order.
  result.sort((a, b) => a.time - b.time || (a.position === "aboveBar" ? -1 : 1));
  return result;
}
