import { isSameDay, isSameMonth } from "date-fns";
import { memo, useMemo, useState } from "react";
import type { FocusEvent, JSX, KeyboardEvent } from "react";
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

const DAYS_PER_WEEK = 7;
const GRID_LABEL = "Calendar month";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const HEADER_LABELS = Array.from(
  { length: DAYS_PER_WEEK },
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

const ARROW_STEPS: Record<string, number | undefined> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -DAYS_PER_WEEK,
  ArrowDown: DAYS_PER_WEEK,
};

function splitIntoWeeks(cells: readonly MonthGridCell[]): MonthGridCell[][] {
  const weeks: MonthGridCell[][] = [];
  for (let start = 0; start < cells.length; start += DAYS_PER_WEEK) {
    weeks.push(cells.slice(start, start + DAYS_PER_WEEK));
  }
  return weeks;
}

export const MonthGrid = memo(function MonthGrid({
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

  const weeks = useMemo(() => splitIntoWeeks(cells), [cells]);

  const initialFocusDate = useMemo(() => {
    const selected =
      selectedDate === null ? undefined : days.find((day) => isSameDay(day, selectedDate));
    return selected ?? days.find((day) => isSameDay(day, today)) ?? days[0] ?? today;
  }, [days, selectedDate, today]);

  const [focusDate, setFocusDate] = useState(() => initialFocusDate);

  // A month change leaves the remembered day outside the visible weeks; fall back to the anchor
  // so a cell always owns the single tab stop.
  const focusKey = dayKey(
    days.some((day) => isSameDay(day, focusDate)) ? focusDate : initialFocusDate,
  );

  const handleGridFocus = (event: FocusEvent<HTMLDivElement>): void => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const key = target.closest<HTMLElement>("[data-day]")?.dataset.day;
    if (key === undefined || key === focusKey) return;
    const focused = cells.find((cell) => cell.key === key);
    if (focused !== undefined) setFocusDate(focused.date);
  };

  const handleGridKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const key = target.closest<HTMLElement>("[data-day]")?.dataset.day;
    if (key === undefined) return;
    const index = cells.findIndex((cell) => cell.key === key);
    if (index === -1) return;

    const weekStart = index - (index % DAYS_PER_WEEK);
    const step = ARROW_STEPS[event.key];
    let nextIndex: number | undefined;
    if (step !== undefined) {
      nextIndex = index + step;
    } else if (event.key === "Home") {
      nextIndex = weekStart;
    } else if (event.key === "End") {
      nextIndex = weekStart + DAYS_PER_WEEK - 1;
    }
    if (nextIndex === undefined) return;

    const next = cells[nextIndex];
    if (next === undefined) return;

    event.preventDefault();
    setFocusDate(next.date);
    event.currentTarget.querySelector<HTMLElement>(`[data-day="${next.key}"]`)?.focus();
  };

  const renderWeek = (week: MonthGridCell[], rowIndex: number): JSX.Element => (
    <tr key={week[0]?.key ?? rowIndex} className="contents">
      {week.map((cell) => (
        <td key={cell.key} aria-selected={cell.isSelected} className="contents">
          <MonthDayCell
            compact={compact}
            date={cell.date}
            events={cell.events}
            isCurrentMonth={cell.isCurrentMonth}
            isToday={cell.isToday}
            isSelected={cell.isSelected}
            onSelect={onSelectDate}
            tabIndex={cell.key === focusKey ? 0 : -1}
          />
        </td>
      ))}
    </tr>
  );

  if (compact) {
    return (
      <div data-compact-month-grid className="flex w-full flex-col gap-(--space-2)">
        <div className="grid h-5 grid-cols-7 items-center">
          {HEADER_LABELS.map((label) => (
            <div
              key={label}
              className="px-(--space-1) text-center type-label leading-none tracking-(--tracking-label) text-muted-foreground uppercase"
            >
              {label}
            </div>
          ))}
        </div>

        <div
          data-compact-month-rows
          role="grid"
          tabIndex={-1}
          aria-label={GRID_LABEL}
          aria-rowcount={weeks.length}
          aria-colcount={DAYS_PER_WEEK}
          className="grid auto-rows-8 grid-cols-7"
          onFocus={handleGridFocus}
          onKeyDown={handleGridKeyDown}
        >
          <table className="contents">
            <tbody className="contents">
              {weeks.map((week, rowIndex) => renderWeek(week, rowIndex))}
            </tbody>
          </table>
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

      <div
        role="grid"
        tabIndex={-1}
        aria-label={GRID_LABEL}
        aria-rowcount={weeks.length}
        aria-colcount={DAYS_PER_WEEK}
        className="grid min-h-0 flex-1 auto-rows-fr grid-cols-7 gap-1 md:gap-3"
        onFocus={handleGridFocus}
        onKeyDown={handleGridKeyDown}
      >
        <table className="contents">
          <tbody className="contents">
            {weeks.map((week, rowIndex) => renderWeek(week, rowIndex))}
          </tbody>
        </table>
      </div>
    </Surface>
  );
});
