import { useQuery } from "@tanstack/react-query";
import type {
  CalendarApiResponse,
  CalendarCategory,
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

let dayCategory: CalendarCategory | undefined;
const categoryListeners = new Set<() => void>();

function subscribeCategory(listener: () => void): () => void {
  categoryListeners.add(listener);
  return () => {
    categoryListeners.delete(listener);
  };
}

function readCategory(): CalendarCategory | undefined {
  return dayCategory;
}

/**
 * The board owns the filter; the day panel reads it so its month key is the
 * board's filtered key and it cannot list events the grid hides.
 */
export function setCalendarDayCategory(category: CalendarCategory | undefined): void {
  if (dayCategory === category) return;
  dayCategory = category;
  for (const listener of categoryListeners) listener();
}

function useCalendarDayCategory(): CalendarCategory | undefined {
  return useSyncExternalStore(subscribeCategory, readCategory, readCategory);
}

function withCategory(query: CalendarQuery, category: CalendarCategory | undefined): CalendarQuery {
  return category === undefined ? query : { ...query, category: [category] };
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
  const category = useCalendarDayCategory();
  const monthQuery = withCategory(getMonthCalendarQuery(day), category);
  const month = useQuery({
    queryKey: queryKeys.calendar.list(monthQuery),
    queryFn: () => getCalendar(monthQuery),
    enabled: false,
  });

  const monthEvents = selectDayEventsFromMonth(month.data, id);
  const needsOwnFetch = monthEvents === null;

  const query = withCategory(
    {
      from: startOfDay(day).toISOString(),
      to: endOfDay(day).toISOString(),
    },
    category,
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
