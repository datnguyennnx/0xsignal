/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import type { CalendarImpact, EconomicEvent } from "@0xsignal/shared";

import { IMPACT_ORDER, summariseAgenda } from "./agenda-summary";

const withImpacts = (...impacts: CalendarImpact[]): Pick<EconomicEvent, "impact">[] =>
  impacts.map((impact) => ({ impact }));

describe("IMPACT_ORDER", () => {
  test("exports the high, medium, low display order", () => {
    expect(IMPACT_ORDER).toEqual(["high", "medium", "low"]);
  });
});

describe("summariseAgenda", () => {
  test("reports an empty agenda without an impact tail", () => {
    expect(summariseAgenda([])).toEqual({
      count: 0,
      countLabel: "No events",
      impacts: { high: 0, medium: 0, low: 0 },
      impactLabel: "",
      label: "No events",
    });
  });

  test("uses the singular for one event", () => {
    expect(summariseAgenda(withImpacts("medium"))).toEqual({
      count: 1,
      countLabel: "1 event",
      impacts: { high: 0, medium: 1, low: 0 },
      impactLabel: "1 medium",
      label: "1 event · 1 medium",
    });
  });

  test("uses the plural for several events", () => {
    expect(summariseAgenda(withImpacts("low", "low", "low"))).toEqual({
      count: 3,
      countLabel: "3 events",
      impacts: { high: 0, medium: 0, low: 3 },
      impactLabel: "3 low",
      label: "3 events · 3 low",
    });
  });

  test("orders all three impacts high, medium, low regardless of input order", () => {
    expect(summariseAgenda(withImpacts("low", "high", "medium", "high"))).toEqual({
      count: 4,
      countLabel: "4 events",
      impacts: { high: 2, medium: 1, low: 1 },
      impactLabel: "2 high · 1 medium · 1 low",
      label: "4 events · 2 high · 1 medium · 1 low",
    });
  });

  test("skips zero impacts while keeping the order", () => {
    expect(summariseAgenda(withImpacts("low", "high"))).toEqual({
      count: 2,
      countLabel: "2 events",
      impacts: { high: 1, medium: 0, low: 1 },
      impactLabel: "1 high · 1 low",
      label: "2 events · 1 high · 1 low",
    });
  });

  test("does not mutate the array it summarises", () => {
    const events = Object.freeze([
      Object.freeze({ impact: "high" as const }),
      Object.freeze({ impact: "low" as const }),
    ]);
    const before = [...events];

    summariseAgenda(events);

    expect(events).toEqual(before);
    expect(events.map((event) => event.impact)).toEqual(["high", "low"]);
  });
});
