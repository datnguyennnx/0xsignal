import type { JSX } from "react";

import { CalendarBoard } from "../components/calendar-board";

/**
 * Compact frame over the shared board: five header controls cannot fit 320px
 * unshrunk, so they wrap here; the tighter gap keeps them on one line at the
 * default density. Month state, data and the day sheet stay in CalendarBoard.
 */
const MOBILE_CALENDAR_CLASS =
  "flex min-h-0 w-full flex-1 flex-col [--row-actions-gap:var(--space-1)] [--press-scale:0.96] [&_.row-actions]:flex-wrap [&_section>output+div]:min-h-0 [&_section>output+div]:flex-1 [&_section>output+div]:overflow-y-auto! [&_section>output+div]:overscroll-contain [&_[data-role=pane]]:[--r-inner:calc(var(--r-outer)-var(--inset))] [&_[data-state]]:[--r-inner:calc(var(--radius-panel)-var(--space-2))] [&_[data-calendar-skeleton-cell]>*]:rounded-[calc(var(--radius-panel)-var(--space-2))]!";

export function MobileCalendar(): JSX.Element {
  return (
    <div data-mobile-calendar className={MOBILE_CALENDAR_CLASS}>
      <CalendarBoard />
    </div>
  );
}
