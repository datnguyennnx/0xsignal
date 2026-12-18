/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { EconomicEvent } from "@0xsignal/shared";
import { cleanup, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";

import { dayKey, getMonthCalendarQuery, type CalendarQueryFilters } from "../lib/date-utils";
import { calendarEventsQueryOptions } from "./use-calendar-data";
import { useCalendarDay } from "./use-calendar-day";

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

function wrapperFor(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client }, children);
  };
}

afterEach(cleanup);

describe("calendar day events", () => {
  test("reads the cached month through the explicit filter key", () => {
    const client = new QueryClient();
    const filters = { category: "fx", impact: "high" } as const;
    const onDay = makeEvent("on-day", new Date(2026, 10, 9, 12));
    const otherDay = makeEvent("other-day", new Date(2026, 10, 10, 12));
    seedMonth(client, DAY, filters, [onDay, otherDay]);

    const { result } = renderHook(() => useCalendarDay(dayKey(DAY), DAY, filters), {
      wrapper: wrapperFor(client),
    });

    expect(result.current.state).toEqual({ status: "ready", data: [onDay], stale: false });
  });

  test("keeps different explicit filters on separate month cache entries", () => {
    const client = new QueryClient();
    const macro = makeEvent("macro-event", new Date(2026, 10, 9, 12));
    const fx = makeEvent("fx-event", new Date(2026, 10, 9, 13));
    seedMonth(client, DAY, {}, [macro]);
    seedMonth(client, DAY, { category: "fx" }, [fx]);

    const unfiltered = renderHook(() => useCalendarDay(dayKey(DAY), DAY, {}), {
      wrapper: wrapperFor(client),
    });
    const filtered = renderHook(() => useCalendarDay(dayKey(DAY), DAY, { category: "fx" }), {
      wrapper: wrapperFor(client),
    });

    expect(unfiltered.result.current.state).toEqual({
      status: "ready",
      data: [macro],
      stale: false,
    });
    expect(filtered.result.current.state).toEqual({
      status: "ready",
      data: [fx],
      stale: false,
    });
  });

  test("reports no-results when the cached month has no events on that day", () => {
    const client = new QueryClient();
    seedMonth(client, DAY, {}, [makeEvent("other-day", new Date(2026, 10, 10, 12))]);

    const { result } = renderHook(() => useCalendarDay(dayKey(DAY), DAY, {}), {
      wrapper: wrapperFor(client),
    });

    expect(result.current.state).toEqual({ status: "empty", reason: "no-results" });
  });

  test("reads the unfiltered month cache when filters are empty", () => {
    const client = new QueryClient();
    const onDay = makeEvent("on-day", new Date(2026, 10, 9, 12));
    seedMonth(client, DAY, {}, [onDay]);

    const { result } = renderHook(() => useCalendarDay(dayKey(DAY), DAY, {}), {
      wrapper: wrapperFor(client),
    });

    expect(result.current.state).toEqual({ status: "ready", data: [onDay], stale: false });
  });
});
