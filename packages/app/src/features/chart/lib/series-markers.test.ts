/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import type { UTCTimestamp } from "lightweight-charts";

import type { EntryTradeMarker } from "@/features/trade/utils/trade-markers";
import { entryMarkersToSeriesMarkers, type EntryMarkerColors } from "./series-markers";

const COLORS: EntryMarkerColors = { up: "#16a34a", down: "#dc2626" };
const utc = (time: number): UTCTimestamp => time as UTCTimestamp;

const entry = (
  id: string,
  time: number,
  side: EntryTradeMarker["side"] = "long",
): EntryTradeMarker => ({
  id,
  time,
  price: 100,
  side,
  dir: side === "long" ? "Open Long" : "Open Short",
  role: "entry",
});

describe("entryMarkersToSeriesMarkers", () => {
  test("maps exposure to position, canvas colour, and the arrow shape", () => {
    const markers = entryMarkersToSeriesMarkers(
      [entry("l", 60, "long"), entry("s", 60, "short")],
      COLORS,
      new Set([60]),
    );

    expect(markers).toEqual([
      { time: utc(60), position: "aboveBar", shape: "arrowDown", color: "#dc2626", size: 1 },
      { time: utc(60), position: "belowBar", shape: "arrowDown", color: "#16a34a", size: 1 },
    ]);
  });

  test("collapses repeated entries per candle per side", () => {
    const markers = entryMarkersToSeriesMarkers(
      [
        entry("1", 60, "long"),
        entry("2", 60, "long"),
        entry("3", 60, "long"),
        entry("4", 60, "short"),
      ],
      COLORS,
      new Set([60]),
    );

    expect(markers).toHaveLength(2);
    expect(markers.map((marker) => marker.position)).toEqual(["aboveBar", "belowBar"]);
  });

  test("drops entries outside a loaded candle bucket", () => {
    const markers = entryMarkersToSeriesMarkers(
      [entry("1", 60), entry("2", 61), entry("3", 90)],
      COLORS,
      new Set([60]),
    );

    expect(markers.map((marker) => marker.time)).toEqual([utc(60)]);
  });

  test("keeps only entry roles and ignores non-finite times", () => {
    const fill = { ...entry("f", 60), role: "fill" as const, side: "buy" as const };
    const markers = entryMarkersToSeriesMarkers(
      [fill, entry("nan", Number.NaN), entry("ok", 60)],
      COLORS,
      new Set([60, Number.NaN]),
    );

    expect(markers).toHaveLength(1);
    expect(markers[0]?.time).toBe(utc(60));
  });

  test("sorts ascending regardless of input order", () => {
    const markers = entryMarkersToSeriesMarkers(
      [entry("3", 180, "short"), entry("1", 60), entry("2", 120, "short")],
      COLORS,
      new Set([60, 120, 180]),
    );

    expect(markers.map((marker) => marker.time)).toEqual([utc(60), utc(120), utc(180)]);
  });
});
