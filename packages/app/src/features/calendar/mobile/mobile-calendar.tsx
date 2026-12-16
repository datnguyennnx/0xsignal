import type { JSX } from "react";

import { CalendarMonthGridSkeleton } from "../components/calendar-month-grid-skeleton";
import { useCalendarBoard } from "../hooks/use-calendar-board";

import { MobileCalendarView } from "./mobile-calendar-view";

/**
 * Compact frame over the shared board hook: the hook keeps the data and month anchor,
 * while MobileCalendarView owns the Month/Week mode and the flat mobile chrome.
 */
const MOBILE_CALENDAR_CLASS = "flex w-full flex-col pb-(--mobile-nav-h)";

export function MobileCalendar(): JSX.Element {
  const board = useCalendarBoard();

  return (
    <div data-mobile-calendar className={MOBILE_CALENDAR_CLASS}>
      <MobileCalendarView
        monthTitle={board.monthTitle}
        monthDate={board.anchor}
        days={board.gridDays}
        today={board.today}
        selectedDate={board.compactSelectedDate}
        state={board.state}
        skeleton={<CalendarMonthGridSkeleton days={board.gridDays} compact />}
        empty={board.emptyCopy}
        category={board.category}
        onCategoryChange={board.changeCategory}
        impact={board.impact}
        onImpactChange={board.setImpact}
        onSelectDate={board.pickDay}
        onPrev={board.previousMonth}
        onNext={board.nextMonth}
        onToday={board.goToToday}
        onRefresh={board.refresh}
        isRefreshing={board.isRefreshing}
      />
    </div>
  );
}
