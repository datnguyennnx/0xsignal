import type { CalendarApiResponse, EconomicEvent } from "@0xsignal/shared";
import { useCallback, useMemo, useState, type JSX, type ReactNode } from "react";

import { isSameDay, startOfWeek } from "date-fns";

import { Region } from "@/components/region";
import type { AsyncState } from "@/lib/async-state";

import {
  MobileCalendarHeader,
  type CalendarCategoryFilterValue,
  type CalendarViewMode,
} from "../components/calendar-header";
import type { ImpactFilterValue } from "../components/calendar-filters-model";
import { MonthGrid } from "../components/month-grid";
import type { CalendarEmptyCopy } from "../hooks/use-calendar-board";
import { dayKey, toEventsByDay, WEEK_STARTS_ON, type EventsByDay } from "../lib/date-utils";

import { MobileDayAgenda, MobileWeekAgenda } from "./mobile-day-agenda";
import { MobileEventSheet } from "./mobile-event-sheet";
import { MobileWeekStrip } from "./mobile-week-strip";
import { useMonthSwipe } from "./use-month-swipe";

const NO_EVENTS: EconomicEvent[] = [];
const NO_DAYS: Date[] = [];
const NO_EVENTS_BY_DAY: EventsByDay = new Map();
const WEEK_OPTIONS = { weekStartsOn: WEEK_STARTS_ON } as const;

function stateEvents(state: AsyncState<CalendarApiResponse>): EconomicEvent[] | undefined {
  if (state.status === "ready") return state.data.events;
  if (state.status === "loading") return state.stale?.events;
  return undefined;
}

interface MobileCalendarViewProps {
  monthTitle: string;
  monthDate: Date;
  days: Date[];
  today: Date;
  selectedDate: Date;
  state: AsyncState<CalendarApiResponse>;
  skeleton: ReactNode;
  empty: CalendarEmptyCopy;
  category: CalendarCategoryFilterValue;
  onCategoryChange: (value: CalendarCategoryFilterValue) => void;
  impact: ImpactFilterValue;
  onImpactChange: (value: ImpactFilterValue) => void;
  onSelectDate: (date: Date) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

function findNextEventDate(
  days: readonly Date[],
  selectedDate: Date,
  eventsByDay: EventsByDay,
): Date | null {
  const selectedIndex = days.findIndex((day) => isSameDay(day, selectedDate));
  const upcoming = selectedIndex === -1 ? days : days.slice(selectedIndex + 1);
  return upcoming.find((day) => (eventsByDay.get(dayKey(day))?.length ?? 0) > 0) ?? null;
}

function leadingDay(week: readonly Date[] | undefined): Date | null {
  return week?.[0] ?? null;
}

export function MobileCalendarView({
  monthTitle,
  monthDate,
  days,
  today,
  selectedDate,
  state,
  skeleton,
  empty,
  category,
  onCategoryChange,
  impact,
  onImpactChange,
  onSelectDate,
  onPrev,
  onNext,
  onToday,
  onRefresh,
  isRefreshing,
}: MobileCalendarViewProps): JSX.Element {
  const [mode, setMode] = useState<CalendarViewMode>("month");
  const [weekStart, setWeekStart] = useState(() => startOfWeek(selectedDate, WEEK_OPTIONS));
  const [openEvent, setOpenEvent] = useState<EconomicEvent | null>(null);

  // A month change replaces the strip's week without an effect flash.
  const monthKey = dayKey(monthDate);
  const [syncedMonthKey, setSyncedMonthKey] = useState(monthKey);
  if (syncedMonthKey !== monthKey) {
    setSyncedMonthKey(monthKey);
    setWeekStart(startOfWeek(selectedDate, WEEK_OPTIONS));
  }

  const weeks = useMemo(() => {
    const result: Date[][] = [];
    for (let index = 0; index < days.length; index += 7) {
      result.push(days.slice(index, index + 7));
    }
    return result;
  }, [days]);

  const activeWeekIndex = useMemo(() => {
    const direct = weeks.findIndex((week) => week.some((day) => isSameDay(day, weekStart)));
    if (direct !== -1) return direct;
    const selected = weeks.findIndex((week) => week.some((day) => isSameDay(day, selectedDate)));
    return selected === -1 ? 0 : selected;
  }, [weeks, weekStart, selectedDate]);

  const activeWeek = weeks[activeWeekIndex] ?? NO_DAYS;

  const events = stateEvents(state);
  const eventsByDay = useMemo(
    () => (events === undefined ? NO_EVENTS_BY_DAY : toEventsByDay(events)),
    [events],
  );
  const selectedKey = dayKey(selectedDate);
  const dayEvents = useMemo(
    () => eventsByDay.get(selectedKey) ?? NO_EVENTS,
    [eventsByDay, selectedKey],
  );
  const nextEventDate = useMemo(
    () => findNextEventDate(days, selectedDate, eventsByDay),
    [days, selectedDate, eventsByDay],
  );

  const monthSwipe = useMonthSwipe({ onSwipeLeft: onNext, onSwipeRight: onPrev });
  const weekSwipe = useMonthSwipe({
    onSwipeLeft: () => {
      const next = leadingDay(weeks[activeWeekIndex + 1]);
      if (next !== null) setWeekStart(next);
    },
    onSwipeRight: () => {
      const previous = leadingDay(weeks[activeWeekIndex - 1]);
      if (previous !== null) setWeekStart(previous);
    },
  });

  const handleSelectDate = useCallback(
    (date: Date) => {
      setWeekStart(startOfWeek(date, WEEK_OPTIONS));
      onSelectDate(date);
    },
    [onSelectDate],
  );

  const handleToday = useCallback(() => {
    setWeekStart(startOfWeek(today, WEEK_OPTIONS));
    onToday();
  }, [onToday, today]);

  const handleCloseEvent = useCallback(() => {
    setOpenEvent(null);
  }, []);

  return (
    <div data-mobile-calendar-view className="flex h-full min-h-0 w-full flex-col">
      <MobileCalendarHeader
        monthTitle={monthTitle}
        mode={mode}
        onModeChange={setMode}
        category={category}
        onCategoryChange={onCategoryChange}
        impact={impact}
        onImpactChange={onImpactChange}
        onPrev={onPrev}
        onNext={onNext}
        onToday={handleToday}
        onRefresh={onRefresh}
        isRefreshing={isRefreshing}
      />

      <Region
        state={state}
        label="Calendar events"
        className="flex min-h-0 flex-1 flex-col"
        skeleton={skeleton}
        empty={empty}
        error={{ title: "Unable to load events", retry: onRefresh }}
      >
        {() => {
          if (mode === "week") {
            return (
              <div className="flex min-h-0 flex-1 flex-col">
                <div data-mobile-week-swipe className="shrink-0" {...weekSwipe}>
                  <MobileWeekStrip
                    days={activeWeek}
                    monthDate={monthDate}
                    today={today}
                    selectedDate={selectedDate}
                    eventsByDay={eventsByDay}
                    onSelectDate={handleSelectDate}
                  />
                </div>
                <MobileWeekAgenda
                  days={activeWeek}
                  eventsByDay={eventsByDay}
                  onOpenEvent={setOpenEvent}
                />
              </div>
            );
          }

          return (
            <div className="flex min-h-0 flex-1 flex-col">
              <div data-mobile-month-swipe className="shrink-0" {...monthSwipe}>
                <MonthGrid
                  compact
                  days={days}
                  monthDate={monthDate}
                  selectedDate={selectedDate}
                  eventsByDay={eventsByDay}
                  onSelectDate={handleSelectDate}
                />
              </div>
              <MobileDayAgenda
                date={selectedDate}
                events={dayEvents}
                nextEventDate={nextEventDate}
                onSelectDate={handleSelectDate}
                onOpenEvent={setOpenEvent}
              />
            </div>
          );
        }}
      </Region>

      <MobileEventSheet event={openEvent} onClose={handleCloseEvent} />
    </div>
  );
}
