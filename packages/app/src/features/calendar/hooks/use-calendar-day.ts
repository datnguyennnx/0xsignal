import { useQuery } from "@tanstack/react-query";
import type {
  CalendarApiResponse,
  CalendarCategory,
  CalendarImpact,
  CalendarQuery,
  EconomicEvent,
} from "@0xsignal/shared";
import { useSyncExternalStore } from "react";

import { endOfDay, startOfDay } from "date-fns";

import type { AsyncState } from "@/lib/async-state";
import { queryKeys } from "@/lib/query-keys";
import { getCalendar } from "@/services/api/calendar";

import { getMonthCalendarQuery, selectDayEventsFromMonth } from "../lib/date-utils";
import { useCalendarEvents } from "./use-calendar-data";

interface CalendarDayFilters {
  readonly category?: CalendarCategory | undefined;
  readonly impact?: CalendarImpact | undefined;
}

let dayFilters: CalendarDayFilters = {};
const filterListeners = new Set<() => void>();

function subscribeFilters(listener: () => void): () => void {
  filterListeners.add(listener);
  return () => {
    filterListeners.delete(listener);
  };
}

function readFilters(): CalendarDayFilters {
  return dayFilters;
}

function replaceFilters(next: CalendarDayFilters): void {
  if (next.category === dayFilters.category && next.impact === dayFilters.impact) return;
  dayFilters = next;
  for (const listener of filterListeners) listener();
}

/**
 * The board owns the filters; the day panel reads them so its month key is the
 * board's filtered key and it cannot list events the grid hides.
 */
export function setCalendarDayCategory(category: CalendarCategory | undefined): void {
  replaceFilters({ ...dayFilters, category });
}

export function setCalendarDayImpact(impact: CalendarImpact | undefined): void {
  replaceFilters({ ...dayFilters, impact });
}

export function useCalendarDayFilters(): CalendarDayFilters {
  return useSyncExternalStore(subscribeFilters, readFilters, readFilters);
}

function withFilters(query: CalendarQuery, filters: CalendarDayFilters): CalendarQuery {
  return {
    ...query,
    ...(filters.category === undefined ? {} : { category: [filters.category] }),
    ...(filters.impact === undefined ? {} : { impact: [filters.impact] }),
  };
}

function toEventsState(state: AsyncState<CalendarApiResponse>): AsyncState<EconomicEvent[]> {
  switch (state.status) {
    case "idle":
      return state;
    case "loading":
      return state.stale === undefined
        ? { status: "loading" }
        : { status: "loading", stale: state.stale.events };
    case "ready":
      return { status: "ready", data: state.data.events, stale: state.stale };
    case "empty":
      return {
        status: "empty",
        reason: state.reason,
        ...(state.stale === undefined ? {} : { stale: state.stale }),
      };
    case "error":
      return state;
  }
  return state;
}

function deriveDayState(
  monthEvents: EconomicEvent[] | null,
  ownState: AsyncState<EconomicEvent[]>,
): AsyncState<EconomicEvent[]> {
  if (monthEvents === null) return ownState;
  if (monthEvents.length === 0) return { status: "empty", reason: "no-results" };
  return { status: "ready", data: monthEvents, stale: false };
}

interface CalendarDayEvents {
  state: AsyncState<EconomicEvent[]>;
  onRetry: () => void;
}

/**
 * Day events read through the board's month cache; the day query only runs when
 * that cache misses. One owner decides the panel's state.
 */
export function useCalendarDay(id: string, day: Date): CalendarDayEvents {
  const filters = useCalendarDayFilters();
  const monthQuery = withFilters(getMonthCalendarQuery(day), filters);
  const month = useQuery({
    queryKey: queryKeys.calendar.list(monthQuery),
    queryFn: () => getCalendar(monthQuery),
    enabled: false,
  });

  const monthEvents = selectDayEventsFromMonth(month.data, id);
  const needsOwnFetch = monthEvents === null;

  const query = withFilters(
    {
      from: startOfDay(day).toISOString(),
      to: endOfDay(day).toISOString(),
    },
    filters,
  );

  const { state: ownState, refetch } = useCalendarEvents(query, {
    enabled: needsOwnFetch,
    emptyReason: "no-results",
  });

  return {
    state: deriveDayState(monthEvents, toEventsState(ownState)),
    onRetry: () => {
      void refetch();
    },
  };
}
