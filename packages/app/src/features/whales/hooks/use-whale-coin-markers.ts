import { useMemo } from "react";
import type { UserFill } from "@0xsignal/shared";

import { useWhaleFills } from "@/features/portfolio/hooks/use-portfolio-data";
import { coinKey } from "../lib/coin-identity";
import { entryMarkers } from "../lib/entry-proof";
import {
  intervalToSeconds,
  mapEntryMarkersToLogicalMarkers,
  mapFillsToLogicalMarkers,
  selectNewestFills,
  type HyperliquidFill,
  type LogicalTradeMarker,
} from "@/features/trade/utils/trade-markers";

const NO_MARKERS: readonly LogicalTradeMarker[] = [];

/**
 * The chart's marker layer defaults to the viewer's fills; on a whale chart that
 * feed belongs to someone else, so the subject's fills replace it outright
 * rather than mixing two accounts under one bubble column.
 *
 * Entries come from the S5 projection so only `Open Long`/`Open Short` become
 * arrows; everything else keeps the bubble treatment.
 */
export function useWhaleCoinMarkers(
  address: string | undefined,
  coin: string,
  interval: string,
): readonly LogicalTradeMarker[] {
  const { data: fills } = useWhaleFills(address);

  return useMemo(() => {
    if (fills === undefined) return NO_MARKERS;

    const canonicalCoin = coinKey(coin);
    const timeframeSec = intervalToSeconds(interval);

    const subjectFills: UserFill[] = [];
    for (const fill of fills) {
      // A fill without `dir` cannot be classified as an open or a close.
      if (fill.dir === undefined) continue;
      if (coinKey(fill.coin) !== canonicalCoin) continue;
      subjectFills.push(fill);
    }

    // One cap for the whole projection, before entries and bubbles split.
    const capped = selectNewestFills(subjectFills);
    const entries = entryMarkers(capped, canonicalCoin);
    const entryIds = new Set(entries.map((entry) => entry.id));

    const bubbleFills: HyperliquidFill[] = [];
    for (const fill of capped) {
      if (fill.dir === undefined) continue;
      if (entryIds.has(String(fill.tid))) continue;
      bubbleFills.push({
        coin: canonicalCoin,
        px: fill.px,
        sz: fill.sz,
        side: fill.side,
        time: fill.time,
        dir: fill.dir,
        hash: fill.hash,
        tid: fill.tid,
      });
    }

    const entryRows = mapEntryMarkersToLogicalMarkers(entries, timeframeSec);
    const bubbles = mapFillsToLogicalMarkers(bubbleFills, timeframeSec, canonicalCoin);
    if (entryRows.length === 0) return bubbles;
    if (bubbles.length === 0) return entryRows;

    return [...entryRows, ...bubbles].toSorted((left, right) => left.time - right.time);
  }, [fills, coin, interval]);
}
