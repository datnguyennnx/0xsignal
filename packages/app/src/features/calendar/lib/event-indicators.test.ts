/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { MAX_EVENT_DOTS, eventDotTone, eventIndicators } from "./event-indicators";

describe("eventIndicators", () => {
  test("reports no dots and no overflow for an empty count", () => {
    expect(eventIndicators(0)).toEqual({ dots: 0, overflow: 0, label: "No events" });
  });

  test("uses one dot per event below the budget", () => {
    expect(eventIndicators(1)).toEqual({ dots: 1, overflow: 0, label: "1 event" });
    expect(eventIndicators(2)).toEqual({ dots: 2, overflow: 0, label: "2 events" });
  });

  test("stops at the dot budget and counts the rest as overflow", () => {
    expect(eventIndicators(MAX_EVENT_DOTS)).toEqual({ dots: 3, overflow: 0, label: "3 events" });
    expect(eventIndicators(4)).toEqual({ dots: 3, overflow: 1, label: "4 events" });
    expect(eventIndicators(10)).toEqual({ dots: 3, overflow: 7, label: "10 events" });
  });

  test("floors fractional counts", () => {
    expect(eventIndicators(2.9)).toEqual({ dots: 2, overflow: 0, label: "2 events" });
    expect(eventIndicators(4.5)).toEqual({ dots: 3, overflow: 1, label: "4 events" });
  });

  test("treats negative and non-finite counts as empty", () => {
    const invalid = [-0.5, -1, -10, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];

    for (const count of invalid) {
      expect(eventIndicators(count)).toEqual({ dots: 0, overflow: 0, label: "No events" });
    }
  });

  test("keeps the dot budget at three", () => {
    expect(MAX_EVENT_DOTS).toBe(3);
  });
});

describe("eventDotTone", () => {
  test("picks the day's highest impact tone", () => {
    expect(eventDotTone([{ impact: "low" }, { impact: "high" }, { impact: "medium" }])).toBe(
      "text-destructive",
    );
    expect(eventDotTone([{ impact: "low" }, { impact: "medium" }])).toBe("text-info");
    expect(eventDotTone([{ impact: "low" }])).toBe("text-muted-foreground");
  });

  test("treats a day without events as muted", () => {
    expect(eventDotTone([])).toBe("text-muted-foreground");
  });
});
