import type { JSX } from "react";

import { PageHeader } from "@/components/page-header";
import { Region } from "@/components/region";

import { useCalendarBoard } from "../hooks/use-calendar-board";
import { toEventsByDay } from "../lib/date-utils";
import { CalendarMonthGridSkeleton } from "./calendar-month-grid-skeleton";
import { CalendarHeader } from "./calendar-header";
import { MonthGrid } from "./month-grid";

/** The expanded calendar. It owns only desktop chrome; the data lives in the shared board hook. */
export function CalendarBoard(): JSX.Element {
  const board = useCalendarBoard();

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-panel">
      <div className="flex flex-wrap items-center gap-inline">
        <PageHeader title="Calendar" subtitle={board.monthTitle} className="min-w-0 flex-1" />

        <CalendarHeader
          category={board.category}
          onCategoryChange={board.changeCategory}
          impact={board.impact}
          onImpactChange={board.setImpact}
          onPrev={board.previousMonth}
          onNext={board.nextMonth}
          onToday={board.goToToday}
          onRefresh={board.refresh}
          isRefreshing={board.isRefreshing}
        />
      </div>

      <Region
        state={board.state}
        label="Calendar events"
        className="flex min-h-0 flex-1 flex-col"
        skeleton={<CalendarMonthGridSkeleton days={board.gridDays} />}
        empty={board.emptyCopy}
        error={{ title: "Unable to load events", retry: board.refresh }}
      >
        {(data) => (
          <MonthGrid
            days={board.gridDays}
            monthDate={board.anchor}
            selectedDate={board.selectedDate}
            eventsByDay={toEventsByDay(data.events)}
            onSelectDate={board.selectDay}
          />
        )}
      </Region>
    </div>
  );
}
