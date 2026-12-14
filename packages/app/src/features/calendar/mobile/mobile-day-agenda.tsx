import type { EconomicEvent } from "@0xsignal/shared";
import { useId, type JSX } from "react";

import { format } from "date-fns";
import { ArrowRight } from "lucide-react";

import { dayKey, formatDayHeading, type EventsByDay } from "../lib/date-utils";

import { MobileEventCard } from "./mobile-event-card";

const NO_EVENTS: EconomicEvent[] = [];

function eventCountLabel(count: number): string {
  return `${count} ${count === 1 ? "event" : "events"}`;
}

interface MobileDayAgendaProps {
  date: Date;
  events: readonly EconomicEvent[];
  nextEventDate: Date | null;
  onSelectDate: (date: Date) => void;
  onOpenEvent: (event: EconomicEvent) => void;
}

/** A lifted, content-sized seat under the flat grid; it grows to the days that exist, never to fill. */
export function MobileDayAgenda({
  date,
  events,
  nextEventDate,
  onSelectDate,
  onOpenEvent,
}: MobileDayAgendaProps): JSX.Element {
  const headingId = useId();

  return (
    <section
      data-mobile-day-agenda
      aria-labelledby={headingId}
      className="flex min-h-0 w-full flex-1 flex-col pt-3"
    >
      <div
        data-mobile-day-seat
        className="flex max-h-full min-h-0 w-full flex-col overflow-hidden rounded-(--radius-panel) bg-(--content-fill) shadow-(--content-shadow)"
      >
        <header className="flex min-w-0 items-baseline justify-between gap-3 px-3 pt-3 pb-2">
          <h2
            id={headingId}
            className="min-w-0 text-[0.9375rem] leading-tight font-semibold tracking-(--tracking-title) text-foreground"
          >
            {formatDayHeading(date)}
          </h2>
          <p className="shrink-0 text-[0.6875rem] tabular-nums text-muted-foreground">
            {eventCountLabel(events.length)}
          </p>
        </header>

        {events.length === 0 ? (
          <div className="flex flex-col items-start gap-1 px-3 py-4">
            <p className="text-[0.8125rem] text-muted-foreground">
              No scheduled events for this date.
            </p>
            {nextEventDate !== null && (
              <button
                type="button"
                onClick={() => {
                  onSelectDate(nextEventDate);
                }}
                className="-ms-2 flex min-h-10 items-center gap-1 rounded-control px-2 text-[0.8125rem] font-medium text-info motion-control press hover:bg-(--control-hover-bg) focus-ring"
              >
                Next events: {format(nextEventDate, "EEE, MMM d")}
                <ArrowRight aria-hidden="true" className="size-4" />
              </button>
            )}
          </div>
        ) : (
          <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pb-1 [&>li:last-child>button]:border-b-0">
            {events.map((event) => (
              <li key={event.id}>
                <MobileEventCard event={event} onSelect={onOpenEvent} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

interface MobileWeekAgendaProps {
  days: readonly Date[];
  eventsByDay: EventsByDay;
  onOpenEvent: (event: EconomicEvent) => void;
}

/** A content-sized feed for the active week, pinned per event day by a sticky header. */
export function MobileWeekAgenda({
  days,
  eventsByDay,
  onOpenEvent,
}: MobileWeekAgendaProps): JSX.Element {
  const eventDays = days
    .map((date) => ({ date, events: eventsByDay.get(dayKey(date)) ?? NO_EVENTS }))
    .filter(({ events }) => events.length > 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col pt-3">
      <div className="flex max-h-full min-h-0 w-full flex-col overflow-hidden rounded-(--radius-panel) bg-(--content-fill) shadow-(--content-shadow)">
        {eventDays.length === 0 ? (
          <div data-mobile-week-feed className="min-h-0 flex-1 overflow-y-auto px-3 py-5">
            <p className="text-[0.8125rem] text-muted-foreground">No events this week.</p>
          </div>
        ) : (
          <div
            data-mobile-week-feed
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2"
          >
            {eventDays.map(({ date, events }) => (
              <section key={dayKey(date)} data-mobile-week-day={dayKey(date)}>
                <h3 className="sticky top-0 z-10 flex min-h-8 items-center border-b border-(--border-subtle) bg-(--content-fill) px-3 py-2 text-xs font-semibold text-foreground">
                  {formatDayHeading(date)}
                  <span className="ml-1 font-normal text-muted-foreground">
                    • {eventCountLabel(events.length)}
                  </span>
                </h3>
                <ul className="flex flex-col">
                  {events.map((event) => (
                    <li key={event.id}>
                      <MobileEventCard event={event} onSelect={onOpenEvent} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
