import { describe, expect, it } from "bun:test";
import { type EventFields, normalizeEvent, stableId } from "../normalizer";

const FIELDS: EventFields = {
  source: "bea",
  sourceEventId: "gdp-2026-q4",
  title: "Gross Domestic Product, 4th Quarter",
  country: "US",
  currency: "USD",
  category: "macro",
  impact: "medium",
  scheduledAt: "2026-12-23T13:30:00.000Z",
  attribution: "U.S. Bureau of Economic Analysis",
};

const EARLY = Date.UTC(2026, 9, 1, 12, 0, 0);
const LATE = Date.UTC(2026, 9, 1, 12, 0, 1);

// Impossible before the clock was a parameter: the old normalizer called
// new Date() itself, so no test could supply a clock or observe which it read.
describe("normalizeEvent", () => {
  it("stamps fetchedAt from now and leaves every other field alone", () => {
    const early = normalizeEvent(FIELDS, EARLY);
    const late = normalizeEvent(FIELDS, LATE);

    expect(early.fetchedAt).toBe("2026-10-01T12:00:00.000Z");
    expect(late.fetchedAt).toBe("2026-10-01T12:00:01.000Z");
    expect(early).not.toEqual(late);
    expect(late).toEqual({ ...early, fetchedAt: "2026-10-01T12:00:01.000Z" });
    expect(late.scheduledAt).toBe("2026-12-23T13:30:00.000Z");
    expect(late.id).toBe(early.id);
  });

  it("derives the id from stableId and normalizes optionals", () => {
    const event = normalizeEvent(
      {
        source: "bea",
        sourceEventId: "abc",
        title: "GDP",
        country: "US",
        currency: "USD",
        category: "macro",
        impact: "medium",
        scheduledAt: new Date("2026-01-30T00:00:00.000Z"),
        attribution: "x",
      },
      Date.parse("2026-01-01T00:00:00.000Z"),
    );

    expect(event.id).toBe(stableId("bea", "abc"));
    expect(event.scheduledAt).toBe("2026-01-30T00:00:00.000Z");
    expect(event.fetchedAt).toBe("2026-01-01T00:00:00.000Z");
    expect(event.period).toBeNull();
    expect(event.allDay).toBe(false);
  });
});
