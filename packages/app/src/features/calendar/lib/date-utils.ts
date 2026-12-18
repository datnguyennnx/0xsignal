import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  getDaysInMonth,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";

import type {
  CalendarCategory,
  CalendarImpact,
  CalendarQuery,
  EconomicEvent,
} from "@0xsignal/shared";

import { dayKey } from "@/lib/day-key";

export type EventsByDay = Map<string, EconomicEvent[]>;

export interface CalendarQueryFilters {
  readonly category?: CalendarCategory | undefined;
  readonly impact?: CalendarImpact | undefined;
}

export const WEEK_STARTS_ON = 0;

const WEEK_OPTIONS = { weekStartsOn: WEEK_STARTS_ON } as const;

export { dayKey };

export function getMonthGridDays(anchor: Date): Date[] {
  const gridStart = startOfWeek(startOfMonth(anchor), WEEK_OPTIONS);
  const gridEnd = endOfWeek(endOfMonth(anchor), WEEK_OPTIONS);
  return eachDayOfInterval({ start: gridStart, end: gridEnd });
}

export function getViewRange(anchor: Date): { from: Date; to: Date } {
  const days = getMonthGridDays(anchor);
  const from = days[0];
  return { from, to: days.at(-1) ?? from };
}

function applyQueryFilters(query: CalendarQuery, filters: CalendarQueryFilters): CalendarQuery {
  return {
    ...query,
    ...(filters.category === undefined ? {} : { category: [filters.category] }),
    ...(filters.impact === undefined ? {} : { impact: [filters.impact] }),
  };
}

/** Shared by the board and day panel so a filtered month has one cache entry. */
export function getMonthCalendarQuery(
  anchor: Date,
  filters: CalendarQueryFilters = {},
): CalendarQuery {
  const { from, to } = getViewRange(anchor);
  const start = new Date(from);
  start.setHours(0, 0, 0, 0);
  const end = new Date(to);
  end.setHours(23, 59, 59, 999);
  return applyQueryFilters({ from: start.toISOString(), to: end.toISOString() }, filters);
}

export function withQueryFilters(
  query: CalendarQuery,
  filters: CalendarQueryFilters = {},
): CalendarQuery {
  return applyQueryFilters(query, filters);
}

/**
 * Derive one day from a cached month response. `null` means the month is not
 * cached (or still loading); an empty array means it is cached and has no
 * events that day. The distinction lets the caller decide whether it still
 * needs its own fetch.
 */
export function selectDayEventsFromMonth(
  data: { readonly events: readonly EconomicEvent[] } | undefined,
  id: string,
): EconomicEvent[] | null {
  if (data === undefined) return null;
  return data.events.filter((event) => dayKey(new Date(event.scheduledAt)) === id);
}

export function shiftAnchor(anchor: Date, direction: -1 | 1): Date {
  return addMonths(anchor, direction);
}

/** Keep a picked day inside the month on screen, preserving its day-of-month. */
export function clampDayToMonth(day: Date, month: Date): Date {
  const dayOfMonth = Math.min(day.getDate(), getDaysInMonth(month));
  return new Date(month.getFullYear(), month.getMonth(), dayOfMonth);
}

export function fallbackDayForMonth(anchor: Date, today: Date): Date {
  return isSameMonth(anchor, today) ? today : startOfMonth(anchor);
}

export function formatMonthTitle(anchor: Date): string {
  return format(anchor, "MMMM yyyy");
}

export function formatWeekdayShort(date: Date): string {
  return format(date, "EEE");
}

export function formatNextEventDate(date: Date): string {
  return format(date, "EEE, MMM d");
}

export function formatEventDetailDate(iso: string): string {
  return format(new Date(iso), "EEEE, MMM d, yyyy");
}

export function formatClockTime(date: Date): string {
  return format(date, "h:mm a");
}

/** Chip and row time text: all-day events have no clock, so they say so once here. */
export function formatEventTime(iso: string, allDay = false): string {
  if (allDay) return "All day";
  return formatClockTime(new Date(iso));
}

/** Panel heading: "Monday, Nov 9". */
export function formatDayHeading(date: Date): string {
  return format(date, "EEEE, MMM d");
}

/** Calendar-date label for aria text and expiry rows; an unparseable input is echoed. */
export function formatDateLabel(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return typeof value === "string" ? value : "";
  return format(date, "MMM d, yyyy");
}

export function toEventsByDay(events: EconomicEvent[]): EventsByDay {
  const byDay: EventsByDay = new Map();
  for (const event of events) {
    const key = dayKey(new Date(event.scheduledAt));
    const bucket = byDay.get(key);
    if (bucket) {
      bucket.push(event);
    } else {
      byDay.set(key, [event]);
    }
  }
  for (const bucket of byDay.values()) {
    bucket.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  }
  return byDay;
}
