import type { EconomicEvent } from "@0xsignal/shared";
import type { JSX } from "react";

import { isSameDay, isSameMonth } from "date-fns";

import { cn } from "cn";

import { dayKey, formatDateLabel, formatWeekdayShort, type EventsByDay } from "../lib/date-utils";
import { eventDotTone, eventIndicators } from "../lib/event-indicators";

const NO_EVENTS: EconomicEvent[] = [];

interface MobileWeekStripProps {
  days: readonly Date[];
  monthDate: Date;
  today: Date;
  selectedDate: Date;
  eventsByDay: EventsByDay;
  onSelectDate: (date: Date) => void;
}

function dayLabel(events: readonly EconomicEvent[]): string {
  return events.length === 1 ? "1 event" : `${events.length} events`;
}

const STRIP_DOT_CLASS = "size-0.75 rounded-full bg-current";

/** One SUN–SAT row for the active week; the date pill is the only paint in the strip. */
export function MobileWeekStrip({
  days,
  monthDate,
  today,
  selectedDate,
  eventsByDay,
  onSelectDate,
}: MobileWeekStripProps): JSX.Element {
  const weekStartKey = days[0] === undefined ? "" : dayKey(days[0]);

  return (
    <div data-mobile-week-strip data-week-start={weekStartKey} className="grid w-full grid-cols-7">
      {days.map((date) => {
        const events = eventsByDay.get(dayKey(date)) ?? NO_EVENTS;
        const { dots } = eventIndicators(events.length);
        const isSelected = isSameDay(date, selectedDate);
        const isToday = isSameDay(date, today);
        const inMonth = isSameMonth(date, monthDate);

        return (
          <button
            key={dayKey(date)}
            type="button"
            aria-pressed={isSelected}
            aria-current={isToday ? "date" : undefined}
            aria-label={`Select ${formatDateLabel(date)}, ${dayLabel(events)}`}
            onClick={() => {
              onSelectDate(date);
            }}
            className="hit-area flex min-w-0 flex-col items-center gap-0.5 py-1 text-center motion-control focus-inset"
          >
            <span className="type-label font-medium tracking-(--tracking-label) text-muted-foreground uppercase">
              {formatWeekdayShort(date)}
            </span>
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-full text-(length:--sheet-title) leading-none tabular-nums",
                isSelected
                  ? "bg-(--selected-fill) font-semibold text-foreground"
                  : isToday
                    ? "font-semibold text-(--selected-ink)"
                    : inMonth
                      ? "text-foreground"
                      : "text-muted-foreground",
              )}
            >
              {date.getDate()}
            </span>
            <span
              aria-hidden="true"
              className={cn("flex h-1 items-center gap-0.5", eventDotTone(events))}
            >
              {Array.from({ length: dots }, (_, index) => (
                <span key={index} data-density-dot className={STRIP_DOT_CLASS} />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}
