import { isSameDay, isSameMonth } from "date-fns";
import { useMemo, useState } from "react";
import type { JSX } from "react";
import type { EconomicEvent } from "@0xsignal/shared";

import { Surface } from "@/components/surface/surface";
import { MonthDayCell } from "./month-day-cell";
import { dayKey, WEEK_STARTS_ON, type EventsByDay } from "../lib/date-utils";

export interface MonthGridProps {
  days: Date[];
  monthDate: Date;
  selectedDate: Date | null;
  eventsByDay: EventsByDay;
  onSelectDate: (date: Date) => void;
  /** Compact rows are touch-sized and fixed instead of stretching to the pane. */
  compact?: boolean;
}

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const HEADER_LABELS = Array.from(
  { length: 7 },
  (_, index) => WEEKDAY_LABELS[(index + WEEK_STARTS_ON) % 7],
);

/** One empty bucket for every day without events, so the prop stays referentially stable. */
const NO_EVENTS: EconomicEvent[] = [];

/** The month surface shape, shared with the loading skeleton so the ladder cannot drift. */
const MONTH_GRID_SURFACE =
  "flex w-full min-h-0 flex-col gap-inline overflow-hidden p-(--space-2) md:p-(--panel-pad) [--r-outer:var(--radius-panel)] [--inset:var(--space-2)] [--r-inner:max(calc(var(--r-outer)_-_var(--inset)),var(--r-rect))] md:[--inset:var(--panel-pad)]";

export const MONTH_GRID_SURFACE_CLASS = `${MONTH_GRID_SURFACE} flex-1`;

interface MonthGridCell {
  date: Date;
  key: string;
  events: EconomicEvent[];
  isCurrentMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
}

export function MonthGrid({
  days,
  monthDate,
  selectedDate,
  eventsByDay,
  onSelectDate,
  compact = false,
}: MonthGridProps): JSX.Element {
  // A snapshot, not a per-render read: a parent tick (refetch/pending) must not
  // hand every cell a fresh "today". It shares the grid's lifetime, like `anchor`.
  const [today] = useState(() => new Date());

  // 42 days x three date comparisons per render is real work; the flags only
  // change when the month, the selection or the event buckets change.
  const cells = useMemo(
    () =>
      days.map<MonthGridCell>((date) => {
        const key = dayKey(date);
        return {
          date,
          key,
          events: eventsByDay.get(key) ?? NO_EVENTS,
          isCurrentMonth: isSameMonth(date, monthDate),
          isToday: isSameDay(date, today),
          isSelected: selectedDate !== null && isSameDay(date, selectedDate),
        };
      }),
    [days, monthDate, selectedDate, eventsByDay, today],
  );

  if (compact) {
    return (
      <div data-compact-month-grid className="flex w-full flex-col gap-2">
        <div className="grid h-5 grid-cols-7 items-center">
          {HEADER_LABELS.map((label) => (
            <div
              key={label}
              className="px-1 text-center text-[0.6875rem] leading-none font-medium tracking-(--tracking-label) text-muted-foreground uppercase"
            >
              {label}
            </div>
          ))}
        </div>

        <div data-compact-month-rows className="grid auto-rows-[2.625rem] grid-cols-7">
          {cells.map(({ key, date, events, isCurrentMonth, isToday, isSelected }) => (
            <MonthDayCell
              key={key}
              compact
              date={date}
              events={events}
              isCurrentMonth={isCurrentMonth}
              isToday={isToday}
              isSelected={isSelected}
              onSelect={onSelectDate}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <Surface surfaceRole="pane" className={MONTH_GRID_SURFACE_CLASS}>
      <div className="grid grid-cols-7 gap-1 md:gap-3">
        {HEADER_LABELS.map((label) => (
          <div
            key={label}
            className="px-1 py-1 text-left type-label font-medium tracking-(--tracking-label) text-muted-foreground uppercase"
          >
            {label}
          </div>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-7 gap-1 md:gap-3">
        {cells.map(({ key, date, events, isCurrentMonth, isToday, isSelected }) => (
          <MonthDayCell
            key={key}
            date={date}
            events={events}
            isCurrentMonth={isCurrentMonth}
            isToday={isToday}
            isSelected={isSelected}
            onSelect={onSelectDate}
          />
        ))}
      </div>
    </Surface>
  );
}
