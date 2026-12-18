/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterEach, describe, expect, test } from "bun:test";
import type { EconomicEvent } from "@0xsignal/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";

import { cleanup, renderDom, renderMarkup } from "../../../../test/render";
import { calendarEventsQueryOptions } from "../hooks/use-calendar-data";
import { dayKey, getMonthCalendarQuery, type CalendarQueryFilters } from "../lib/date-utils";

import { CalendarDayPanel } from "./calendar-day-panel";
import { CalendarMonthGridSkeleton } from "./calendar-month-grid-skeleton";

const count = (haystack: string, needle: string): number => haystack.split(needle).length - 1;

const DAY = new Date(2026, 10, 9);

function makeEvent(id: string, scheduledAt: Date): EconomicEvent {
  return {
    id,
    source: "bls",
    sourceEventId: id,
    title: id,
    country: "US",
    currency: "USD",
    category: "fx",
    impact: "high",
    scheduledAt: scheduledAt.toISOString(),
    allDay: false,
    period: null,
    forecast: null,
    previous: null,
    actual: null,
    revised: null,
    sourceUrl: null,
    attribution: "test",
    fetchedAt: new Date(2026, 0, 1).toISOString(),
  };
}

function seedMonth(
  client: QueryClient,
  date: Date,
  filters: CalendarQueryFilters,
  events: EconomicEvent[],
): void {
  const options = calendarEventsQueryOptions(getMonthCalendarQuery(date, filters), {
    meta: { anchor: date },
  });
  client.setQueryData(options.queryKey, {
    events,
    sources: [],
    fetchedAt: "2026-01-01T00:00:00.000Z",
  });
}

afterEach(cleanup);

describe("calendar month-grid skeleton", () => {
  test("reserves the weekday header and one cell per grid day", () => {
    const days = Array.from({ length: 35 }, (_, index) => new Date(2026, 0, index + 1));
    const html = renderMarkup(<CalendarMonthGridSkeleton days={days} />);

    expect(count(html, "data-calendar-skeleton-head")).toBe(7);
    expect(count(html, "data-calendar-skeleton-cell")).toBe(35);
  });

  test("compact skeleton reserves the agenda seat", () => {
    const days = Array.from({ length: 35 }, (_, index) => new Date(2026, 0, index + 1));
    const html = renderMarkup(<CalendarMonthGridSkeleton days={days} compact />);

    expect(count(html, "data-calendar-skeleton-head")).toBe(7);
    expect(count(html, "data-calendar-skeleton-cell")).toBe(35);
    expect(count(html, "data-mobile-day-seat")).toBe(1);
  });

  test("announces loading instead of exposing decorative skeletons", () => {
    const html = renderMarkup(
      <CalendarMonthGridSkeleton
        days={Array.from({ length: 7 }, (_, i) => new Date(2026, 0, i + 1))}
      />,
    );

    expect(html).toContain("<output");
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('aria-hidden="true"');
  });
});

describe("calendar day panel filters", () => {
  test("reads the board filters from the URL for the cached month", () => {
    const client = new QueryClient();
    const filteredEvent = makeEvent("fx-event", new Date(2026, 10, 9, 12));
    const unfilteredEvent = makeEvent("macro-event", new Date(2026, 10, 9, 12));
    seedMonth(client, DAY, { category: "fx", impact: "high" }, [filteredEvent]);
    seedMonth(client, DAY, {}, [unfilteredEvent]);

    const view = renderDom(
      <MemoryRouter initialEntries={["/calendar?category=fx&impact=high"]}>
        <QueryClientProvider client={client}>
          <CalendarDayPanel id={dayKey(DAY)} />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(view.getByText("fx-event")).toBeDefined();
    expect(view.queryByText("macro-event")).toBeNull();
  });

  test("ignores unrecognized URL filter values", () => {
    const client = new QueryClient();
    const unfilteredEvent = makeEvent("macro-event", new Date(2026, 10, 9, 12));
    seedMonth(client, DAY, {}, [unfilteredEvent]);
    seedMonth(client, DAY, { category: "fx" }, [makeEvent("fx-event", new Date(2026, 10, 9, 12))]);

    const view = renderDom(
      <MemoryRouter initialEntries={["/calendar?category=invalid&impact=unknown"]}>
        <QueryClientProvider client={client}>
          <CalendarDayPanel id={dayKey(DAY)} />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(view.getByText("macro-event")).toBeDefined();
    expect(view.queryByText("fx-event")).toBeNull();
  });
});
