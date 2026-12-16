import type { EconomicEvent } from "@0xsignal/shared";
import { memo, useId, useMemo, type JSX } from "react";

import { format } from "date-fns";
import { ArrowRight } from "lucide-react";

import { summariseAgenda, type AgendaSummary } from "../lib/agenda-summary";
import { dayKey, formatDayHeading, type EventsByDay } from "../lib/date-utils";

import { MobileEventCard } from "./mobile-event-card";

const NO_EVENTS: EconomicEvent[] = [];
const IMPACT_ORDER = ["high", "medium", "low"] as const;

function eventCountLabel(count: number): string {
  return `${count} ${count === 1 ? "event" : "events"}`;
}

/** The visible label joins tallies with middots, so give assistive tech the comma form. */
function spokenSummary(summary: AgendaSummary): string {
  const tallies = IMPACT_ORDER.filter((impact) => summary.impacts[impact] > 0).map(
    (impact) => `${summary.impacts[impact]} ${impact} impact`,
  );
  return tallies.length === 0 ? summary.countLabel : `${summary.countLabel}, ${tallies.join(", ")}`;
}

interface MobileDayAgendaProps {
  date: Date;
  events: readonly EconomicEvent[];
  nextEventDate: Date | null;
  onSelectDate: (date: Date) => void;
  onOpenEvent: (event: EconomicEvent) => void;
}

/** A lifted, content-sized seat under the flat grid; it grows to the days that exist, never to fill. */
export const MobileDayAgenda = memo(function MobileDayAgenda({
  date,
  events,
  nextEventDate,
  onSelectDate,
  onOpenEvent,
}: MobileDayAgendaProps): JSX.Element {
  const headingId = useId();
  const summary = useMemo(() => summariseAgenda(events), [events]);

  return (
    <section
      data-mobile-day-agenda
      aria-labelledby={headingId}
      className="flex w-full flex-col pt-3"
    >
      <div
        data-mobile-day-seat
        className="flex w-full flex-col overflow-hidden rounded-(--radius-panel) bg-(--content-fill) shadow-(--content-shadow)"
      >
        <header className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 pt-3 pb-2">
          <h2
            id={headingId}
            className="min-w-0 text-(length:--sheet-title) leading-(--line-height-title) font-semibold tracking-(--tracking-title) text-foreground"
          >
            {formatDayHeading(date)}
          </h2>
          <p
            data-agenda-summary
            aria-label={spokenSummary(summary)}
            className="ms-auto min-w-0 text-right text-(length:--text-body) leading-(--line-height-body) text-pretty tabular-nums text-muted-foreground"
          >
            {summary.label}
          </p>
        </header>

        {events.length === 0 ? (
          <div className="flex flex-col items-start gap-1 px-3 py-4">
            <p className="text-(length:--text-body) leading-(--line-height-body) text-muted-foreground">
              No scheduled events for this date.
            </p>
            {nextEventDate !== null && (
              <button
                type="button"
                onClick={() => {
                  onSelectDate(nextEventDate);
                }}
                className="-ms-2 flex min-h-10 items-center gap-1 rounded-control px-2 text-(length:--text-body) leading-(--line-height-body) font-medium text-info motion-control press hover:bg-(--control-hover-bg) focus-ring"
              >
                Next events: {format(nextEventDate, "EEE, MMM d")}
                <ArrowRight aria-hidden="true" className="size-4" />
              </button>
            )}
          </div>
        ) : (
          <ul className="flex flex-col gap-1 pb-1">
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
});

interface MobileWeekAgendaProps {
  days: readonly Date[];
  eventsByDay: EventsByDay;
  onOpenEvent: (event: EconomicEvent) => void;
}

/** A content-sized feed for the active week, pinned per event day by a sticky header. */
export const MobileWeekAgenda = memo(function MobileWeekAgenda({
  days,
  eventsByDay,
  onOpenEvent,
}: MobileWeekAgendaProps): JSX.Element {
  const eventDays = useMemo(
    () =>
      days
        .map((date) => ({ date, events: eventsByDay.get(dayKey(date)) ?? NO_EVENTS }))
        .filter(({ events }) => events.length > 0),
    [days, eventsByDay],
  );

  return (
    <div className="flex w-full flex-col pt-3">
      <div className="flex w-full flex-col overflow-hidden rounded-(--radius-panel) bg-(--content-fill) shadow-(--content-shadow)">
        {eventDays.length === 0 ? (
          <div data-mobile-week-feed className="px-3 py-5">
            <p className="text-(length:--text-body) leading-(--line-height-body) text-muted-foreground">
              No events this week.
            </p>
          </div>
        ) : (
          <div data-mobile-week-feed className="pb-2">
            {eventDays.map(({ date, events }) => (
              <section key={dayKey(date)} data-mobile-week-day={dayKey(date)}>
                <h3 className="sticky top-0 z-10 flex min-h-8 items-center bg-(--content-fill) px-3 py-2 text-(length:--sheet-title) leading-(--line-height-title) font-semibold tracking-(--tracking-title) text-foreground">
                  {formatDayHeading(date)}
                  <span className="ml-1 text-(length:--text-body) leading-(--line-height-body) font-normal tabular-nums text-muted-foreground">
                    • {eventCountLabel(events.length)}
                  </span>
                </h3>
                <ul className="flex flex-col gap-1">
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
});
