import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type {
  CalendarApiResponse,
  CalendarCategory,
  CalendarImpact,
  CalendarQuery,
} from "@0xsignal/shared";

import { toAsyncState, type AsyncState } from "@/lib/async-state";
import { queryKeys } from "@/lib/query-keys";
import { getCalendar } from "@/services/api/calendar";

import { categoryEmptyReason } from "../components/calendar-filters-model";

const CALENDAR_STALE_TIME = 5 * 60 * 1000;

export type CalendarEventsState = AsyncState<CalendarApiResponse>;

interface CalendarQueryMeta {
  /** The anchor the request was built from; placeholder data names its own month. */
  readonly anchor: Date;
  readonly category?: CalendarCategory[];
  readonly impact?: CalendarImpact[];
}

interface CalendarQueryResult extends CalendarApiResponse {
  readonly meta?: CalendarQueryMeta;
}

interface CalendarEventsQueryOptions {
  /** Keep the previous month rendered while the next month request is in flight. */
  readonly keepPreviousData?: boolean;
  /** Disable the request when a day can be derived from the cached month. */
  readonly enabled?: boolean;
  /** An unfiltered month is first-use empty; a filtered one is no-results. */
  readonly emptyReason?: "first-use" | "no-results";
  /** The filters behind this request, so labels can follow the data on screen. */
  readonly meta?: CalendarQueryMeta;
}

export function calendarEventsQueryOptions(
  query: CalendarQuery,
  options: CalendarEventsQueryOptions = {},
) {
  const { meta } = options;
  return {
    queryKey: queryKeys.calendar.list(query),
    queryFn: async (): Promise<CalendarQueryResult> => {
      const data = await getCalendar(query);
      return meta === undefined ? data : { ...data, meta };
    },
    staleTime: CALENDAR_STALE_TIME,
    ...(options.keepPreviousData === true ? { placeholderData: keepPreviousData } : {}),
    ...(options.enabled === undefined ? {} : { enabled: options.enabled }),
  };
}

function defaultEmptyReason(query: CalendarQuery): "first-use" | "no-results" {
  return categoryEmptyReason(query.category?.[0] ?? "all");
}

export function useCalendarEvents(query: CalendarQuery, options: CalendarEventsQueryOptions = {}) {
  const result = useQuery(calendarEventsQueryOptions(query, options));

  const state = toAsyncState({
    enabled: options.enabled ?? true,
    isPending: result.isPending,
    isFetching: result.isFetching,
    isPlaceholderData: result.isPlaceholderData,
    isError: result.isError,
    error: result.error,
    data: result.data,
    isEmpty: (data) => data.events.length === 0,
    emptyReason: options.emptyReason ?? defaultEmptyReason(query),
  });

  return { ...result, state };
}
