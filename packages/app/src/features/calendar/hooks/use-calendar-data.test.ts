/// <reference types="bun-types" />
import { afterEach, describe, expect, test } from "bun:test";
import { keepPreviousData } from "@tanstack/react-query";
import type { CalendarCategory, CalendarImpact, CalendarQuery } from "@0xsignal/shared";

import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import * as calendarApi from "@/services/api/calendar";

import { calendarEventsQueryOptions } from "./use-calendar-data";

const QUERY: CalendarQuery = {
  from: "2026-11-01T00:00:00.000Z",
  to: "2026-12-05T23:59:59.999Z",
};

const scopes: ModuleStubScope[] = [];

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.restore();
});

function stubCalendar(): void {
  scopes.push(
    stubModule(calendarApi, () => ({
      getCalendar: async () => ({ events: [] }),
    })),
  );
}

interface TestMeta {
  readonly anchor: Date;
  readonly category?: CalendarCategory[];
  readonly impact?: CalendarImpact[];
}

describe("calendarEventsQueryOptions", () => {
  test("keeps the previous month visible only when asked", () => {
    const month = calendarEventsQueryOptions(QUERY, { keepPreviousData: true });
    const plain = calendarEventsQueryOptions(QUERY);

    expect(month.placeholderData).toBe(keepPreviousData);
    expect(plain).not.toHaveProperty("placeholderData");
  });

  test("only carries an enabled flag when the caller provides one", () => {
    expect(calendarEventsQueryOptions(QUERY, { enabled: false }).enabled).toBe(false);
    expect(calendarEventsQueryOptions(QUERY)).not.toHaveProperty("enabled");
  });

  test("returns the meta of the query that produced the data", async () => {
    stubCalendar();
    const anchor = new Date(2026, 10, 1);
    const meta: TestMeta = { anchor, category: ["fx"], impact: ["high"] };

    const result = await calendarEventsQueryOptions(QUERY, { meta }).queryFn();

    expect(result.meta).toEqual(meta);
    expect(result.meta?.anchor).toBe(anchor);
    expect(await calendarEventsQueryOptions(QUERY).queryFn()).not.toHaveProperty("meta");
  });

  test("placeholder data keeps the previous query's meta after the key changes", async () => {
    stubCalendar();
    const previousMeta: TestMeta = { anchor: new Date(2026, 10, 1) };
    const previous = await calendarEventsQueryOptions(QUERY, { meta: previousMeta }).queryFn();

    const next = calendarEventsQueryOptions(
      { from: "2026-12-01T00:00:00.000Z", to: "2027-01-02T23:59:59.999Z" },
      { keepPreviousData: true, meta: { anchor: new Date(2026, 11, 1) } },
    );

    expect(next.placeholderData).toBe(keepPreviousData);
    const kept = next.placeholderData?.(previous);

    expect(kept).toBe(previous);
    expect(kept?.meta?.anchor).toBe(previousMeta.anchor);
    expect(kept?.meta?.anchor).not.toEqual(new Date(2026, 11, 1));
  });
});
