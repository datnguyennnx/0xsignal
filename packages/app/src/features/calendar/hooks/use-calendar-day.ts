import { useQuery } from "@tanstack/react-query";
import type { CalendarApiResponse, EconomicEvent } from "@0xsignal/shared";

import { endOfDay, startOfDay } from "date-fns";

import type { AsyncState } from "@/lib/async-state";

import {
  isCategoryFilterValue,
  isImpactFilterValue,
  type CalendarCategoryFilterValue,
  type ImpactFilterValue,
} from "../components/calendar-filters-model";
import {
  getMonthCalendarQuery,
  selectDayEventsFromMonth,
  withQueryFilters,
  type CalendarQueryFilters,
} from "../lib/date-utils";
import { calendarEventsQueryOptions, useCalendarEvents } from "./use-calendar-data";

export const CALENDAR_FILTER_PARAMS = {
  category: "category",
  impact: "impact",
} as const;

export interface CalendarFilterSelection {
  readonly category: CalendarCategoryFilterValue;
  readonly impact: ImpactFilterValue;
}

export function readCalendarFilters(params: URLSearchParams): CalendarFilterSelection {
  const category = params.get(CALENDAR_FILTER_PARAMS.category);
  const impact = params.get(CALENDAR_FILTER_PARAMS.impact);
  return {
    category: category !== null && isCategoryFilterValue(category) ? category : "all",
    impact: impact !== null && isImpactFilterValue(impact) ? impact : "all",
  };
}

export function withCalendarFilters(
  params: URLSearchParams,
  category: CalendarCategoryFilterValue,
  impact: ImpactFilterValue,
): URLSearchParams {
  const next = new URLSearchParams(params);
  if (category === "all") next.delete(CALENDAR_FILTER_PARAMS.category);
  else next.set(CALENDAR_FILTER_PARAMS.category, category);
  if (impact === "all") next.delete(CALENDAR_FILTER_PARAMS.impact);
  else next.set(CALENDAR_FILTER_PARAMS.impact, impact);
  return next;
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
 * Day events read through the month cache; the day query only runs when that
 * cache misses. Explicit filters pick the month entry the panel consults.
 */
export function useCalendarDay(
  id: string,
  day: Date,
  filters: CalendarQueryFilters,
): CalendarDayEvents {
  const monthQuery = getMonthCalendarQuery(day, filters);
  const month = useQuery(calendarEventsQueryOptions(monthQuery, { enabled: false }));

  const monthEvents = selectDayEventsFromMonth(month.data, id);
  const needsOwnFetch = monthEvents === null;

  const query = withQueryFilters(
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
