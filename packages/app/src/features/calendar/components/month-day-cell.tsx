import { memo } from "react";
import type { JSX } from "react";
import type { EconomicEvent } from "@0xsignal/shared";

import { format } from "date-fns";

import { cn } from "cn";
import { surfaceAttrs } from "@/components/surface/surface-attrs";

import { formatDateLabel } from "../lib/date-utils";
import { EventChip } from "./event-chip";
import { areMonthDayCellPropsEqual, type MonthDayCellProps } from "./month-day-cell-logic";

const VISIBLE_CHIP_SLOTS = 3;

const CELL_CLASS =
  "relative flex h-full min-h-0 min-w-0 flex-col gap-0.5 [--r-inner:var(--radius-control)] [--surface-fill:var(--surface-panel)] rounded-(--r-inner) p-1 text-left motion-control hover:bg-(--control-hover-bg) data-[state=selected]:bg-(--selected-fill) data-[state=selected]:hover:bg-(--selected-fill) data-[state=out-of-month]:text-muted-foreground md:gap-1 md:p-3";

const CELL_SURFACE = surfaceAttrs({ role: "card" });

const HEADER_CLASS = "pointer-events-none relative z-10 flex min-w-0 items-center gap-1 md:gap-2";

const WEEKDAY_CLASS =
  "hidden type-label font-medium tracking-(--tracking-label) text-muted-foreground uppercase md:inline";

const DATE_CLASS = "type-data font-semibold tabular-nums";

const COUNT_CLASS = "ml-auto hidden type-label tabular-nums text-muted-foreground md:inline";

const CHIP_HOST_CLASS = "[--r-inner:var(--radius-chip)]";

const EVENT_LIST_CLASS = `pointer-events-none relative z-10 hidden min-h-0 min-w-0 flex-1 flex-col gap-1 overflow-hidden md:flex ${CHIP_HOST_CLASS}`;

const DOT_ROW_CLASS =
  "pointer-events-none relative z-10 flex flex-wrap items-center gap-1 md:hidden";

const DOT_CLASS = "size-1 rounded-full bg-current opacity-60";

const DOT_OVERFLOW_CLASS = "type-label leading-none tabular-nums text-muted-foreground";

const OVERFLOW_CLASS = `pointer-events-auto relative z-10 hidden h-(--calendar-date-size) w-full shrink-0 rounded-(--r-inner) px-2 text-left type-label font-medium text-muted-foreground motion-control hover:bg-(--control-hover-bg) hover:text-foreground focus-inset md:block ${CHIP_HOST_CLASS}`;

type DayState = "selected" | "today" | "default" | "out-of-month";

function getDayState(isSelected: boolean, isToday: boolean, isCurrentMonth: boolean): DayState {
  if (isSelected) return "selected";
  if (isToday) return "today";
  return isCurrentMonth ? "default" : "out-of-month";
}

interface DayEventListProps {
  events: EconomicEvent[];
  date: Date;
  onSelect: (date: Date) => void;
}

function DayEventList({ events, date, onSelect }: DayEventListProps): JSX.Element {
  const visible = events.slice(0, VISIBLE_CHIP_SLOTS);
  const overflow = events.length - visible.length;

  return (
    <>
      <div className={EVENT_LIST_CLASS}>
        {visible.map((event) => (
          <EventChip key={event.id} event={event} />
        ))}
      </div>

      {overflow > 0 && (
        <button
          type="button"
          aria-label={`Show ${overflow} more events on ${formatDateLabel(date)}`}
          onClick={() => {
            onSelect(date);
          }}
          className={OVERFLOW_CLASS}
        >
          +{overflow} more
        </button>
      )}
    </>
  );
}

function DesktopMonthDayCell({
  date,
  events,
  isCurrentMonth,
  isToday,
  isSelected,
  onSelect,
}: MonthDayCellProps): JSX.Element {
  const eventLabel = events.length === 1 ? "1 event" : `${events.length} events`;
  const dataState = getDayState(isSelected, isToday, isCurrentMonth);

  return (
    <div data-state={dataState} {...CELL_SURFACE} className={CELL_CLASS}>
      <button
        type="button"
        aria-pressed={isSelected}
        aria-current={isToday ? "date" : undefined}
        aria-label={`Select ${formatDateLabel(date)}, ${eventLabel}`}
        onClick={() => {
          onSelect(date);
        }}
        className="absolute inset-0 z-0 cursor-pointer rounded-(--r-inner) focus-inset"
      />

      <div className={HEADER_CLASS}>
        <span className={WEEKDAY_CLASS}>{format(date, "EEE")}</span>
        <span className={isToday ? `${DATE_CLASS} text-info` : DATE_CLASS}>{date.getDate()}</span>
        <span className={COUNT_CLASS}>{eventLabel}</span>
      </div>

      {events.length > 0 && (
        <div className={DOT_ROW_CLASS} aria-hidden="true">
          {events.slice(0, VISIBLE_CHIP_SLOTS).map((event) => (
            <span key={event.id} className={DOT_CLASS} />
          ))}
          {events.length > VISIBLE_CHIP_SLOTS && (
            <span className={DOT_OVERFLOW_CLASS}>+{events.length - VISIBLE_CHIP_SLOTS}</span>
          )}
        </div>
      )}

      <DayEventList events={events} date={date} onSelect={onSelect} />
    </div>
  );
}

const COMPACT_CELL_CLASS =
  "relative flex h-full min-w-0 flex-col items-center justify-center gap-0.5 p-0.5 text-left";

const COMPACT_NUMBER_CLASS =
  "pointer-events-none relative z-10 flex size-8 items-center justify-center rounded-full text-[0.9375rem] leading-none font-semibold tabular-nums";

const COMPACT_DOT_OPACITY = ["opacity-100", "opacity-60", "opacity-30"] as const;

function CompactMonthDayCell({
  date,
  events,
  isCurrentMonth,
  isToday,
  isSelected,
  onSelect,
}: MonthDayCellProps): JSX.Element {
  const eventLabel = events.length === 1 ? "1 event" : `${events.length} events`;
  const dataState = getDayState(isSelected, isToday, isCurrentMonth);
  const numberClass = cn(
    COMPACT_NUMBER_CLASS,
    isSelected
      ? "bg-(--selected-fill) text-foreground"
      : isToday
        ? "text-info"
        : isCurrentMonth
          ? "text-foreground"
          : "text-muted-foreground",
  );

  return (
    <div data-state={dataState} data-compact-month-day className={COMPACT_CELL_CLASS}>
      <button
        type="button"
        aria-pressed={isSelected}
        aria-current={isToday ? "date" : undefined}
        aria-label={`Select ${formatDateLabel(date)}, ${eventLabel}`}
        onClick={() => {
          onSelect(date);
        }}
        className="absolute inset-0 z-0 cursor-pointer rounded-control focus-inset"
      />

      <span data-day-number className={numberClass}>
        {date.getDate()}
      </span>

      {events.length > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none relative z-10 flex h-[3px] gap-[3px]"
        >
          {events.slice(0, VISIBLE_CHIP_SLOTS).map((event, index) => (
            <span
              key={event.id}
              data-density-dot
              className={cn("size-[3px] rounded-full bg-current", COMPACT_DOT_OPACITY[index])}
            />
          ))}
        </span>
      )}
    </div>
  );
}

type MonthDayCellComponentProps = MonthDayCellProps & { readonly compact?: boolean | undefined };

function areMonthDayCellComponentPropsEqual(
  previous: MonthDayCellComponentProps,
  next: MonthDayCellComponentProps,
): boolean {
  return previous.compact === next.compact && areMonthDayCellPropsEqual(previous, next);
}

export const MonthDayCell = memo(function MonthDayCell({
  compact = false,
  ...props
}: MonthDayCellComponentProps): JSX.Element {
  return compact ? <CompactMonthDayCell {...props} /> : <DesktopMonthDayCell {...props} />;
}, areMonthDayCellComponentPropsEqual);
