/// <reference types="bun-types" />
import { afterEach, describe, expect, test } from "bun:test";
import type { EconomicEvent } from "@0xsignal/shared";
import { within } from "@testing-library/react";

import { cleanup, fireEvent, renderDom, renderMarkup } from "../../../../test/render";

import { CalendarMonthGridSkeleton } from "../components/calendar-month-grid-skeleton";
import { MonthGrid } from "../components/month-grid";
import { dayKey } from "../lib/date-utils";

import { MobileDayAgenda, MobileWeekAgenda } from "./mobile-day-agenda";
import { MobileEventCard } from "./mobile-event-card";
import { MobileEventSheet } from "./mobile-event-sheet";

const noop = (): void => {};

afterEach(cleanup);

const count = (haystack: string, needle: string): number => haystack.split(needle).length - 1;

function calendarEvent(overrides: Partial<EconomicEvent> = {}): EconomicEvent {
  return {
    id: "calendar-event",
    source: "bls",
    sourceEventId: "calendar-event",
    title: "CPI release",
    country: "US",
    currency: "USD",
    category: "macro",
    impact: "high",
    scheduledAt: new Date(2026, 11, 9, 12).toISOString(),
    allDay: false,
    period: null,
    forecast: null,
    previous: null,
    actual: null,
    revised: null,
    sourceUrl: null,
    attribution: "test",
    fetchedAt: new Date(2026, 0, 1).toISOString(),
    ...overrides,
  };
}

describe("compact calendar presentation", () => {
  test("lays the compact month flat with one selected pill and three dots at most", () => {
    const day = new Date(2026, 11, 9);
    const events = Array.from({ length: 5 }, (_, index) =>
      calendarEvent({ id: `event-${index}`, title: `Event ${index}` }),
    );
    const html = renderMarkup(
      <MonthGrid
        compact
        days={[day]}
        monthDate={day}
        selectedDate={day}
        eventsByDay={new Map([[dayKey(day), events]])}
        onSelectDate={noop}
      />,
    );

    expect(html).toContain("data-compact-month-grid");
    expect(html).toContain("auto-rows-[2.625rem]");
    expect(html).not.toContain("auto-rows-fr");
    expect(count(html, "data-density-dot")).toBe(3);
    expect(html).toContain("size-[3px]");
    expect(html).not.toContain("+2");
    expect(html).not.toContain("+5");
    expect(html).toContain('data-state="selected"');
    expect(html).toContain("size-8");
    expect(html).not.toContain('data-role="card"');
    expect(html).not.toContain("auto-rows-[minmax");
  });

  test("keeps the compact skeleton on the same fixed rows", () => {
    const days = Array.from({ length: 42 }, (_, index) => new Date(2026, 11, index + 1));
    const html = renderMarkup(<CalendarMonthGridSkeleton days={days} compact />);

    expect(html).toContain("auto-rows-[2.625rem]");
    expect(html).not.toContain("40dvh");
    expect(html).not.toContain("auto-rows-fr");
    expect(count(html, "data-calendar-skeleton-cell")).toBe(42);
  });

  test("shows the selected day header, count and flat event rows on one lifted seat", () => {
    const day = new Date(2026, 11, 9);
    const html = renderMarkup(
      <MobileDayAgenda
        date={day}
        events={[calendarEvent()]}
        nextEventDate={null}
        onSelectDate={noop}
        onOpenEvent={noop}
      />,
    );

    expect(html).toContain("data-mobile-day-seat");
    expect(html).toContain("rounded-(--radius-panel)");
    expect(html).toContain("bg-(--content-fill)");
    expect(html).toContain("shadow-(--content-shadow)");
    expect(html).not.toContain("border-t");
    expect(html).toContain("Wednesday, Dec 9");
    expect(html).toContain("text-[0.9375rem]");
    expect(html).toContain("1 event");
    expect(html).toContain("CPI release");
    expect(html).toContain("12:00 PM");
    expect(html).toContain("Macro");
    expect(html).toContain("High impact");
    expect(html).toContain("min-h-[3.25rem]");
    expect(html).toContain("text-[0.6875rem]");
    expect(html).toContain("text-[0.8125rem]");
    expect(html).toContain("border-(--border-subtle)");
    expect(html).toContain("max-h-full");
    expect(html).not.toContain("pb-(--mobile-scroll-pad)");
    expect(html).not.toContain("Details");
    expect(html).not.toContain(">Today<");
    expect(html).not.toContain('data-role="card"');
  });

  test("opens the event sheet from an event row", () => {
    const opened: { value: EconomicEvent | null } = { value: null };
    const view = renderDom(
      <MobileDayAgenda
        date={new Date(2026, 11, 9)}
        events={[calendarEvent()]}
        nextEventDate={null}
        onSelectDate={noop}
        onOpenEvent={(event) => {
          opened.value = event;
        }}
      />,
    );

    fireEvent.click(view.getByRole("button", { name: /CPI release/ }));

    expect(opened.value?.id).toBe("calendar-event");
  });

  test("jumps from an empty day to the next date that has events", () => {
    const next = new Date(2026, 11, 18);
    const picked: { value: Date | null } = { value: null };
    const view = renderDom(
      <MobileDayAgenda
        date={new Date(2026, 11, 9)}
        events={[]}
        nextEventDate={next}
        onSelectDate={(date) => {
          picked.value = date;
        }}
        onOpenEvent={noop}
      />,
    );

    expect(view.getByText("0 events")).toBeDefined();
    fireEvent.click(view.getByRole("button", { name: /Next events: Fri, Dec 18/ }));

    expect(picked.value?.getTime()).toBe(next.getTime());
  });

  test("keeps the week agenda headers sticky inside the feed", () => {
    const day = new Date(2026, 11, 9);
    const html = renderMarkup(
      <MobileWeekAgenda
        days={[day]}
        eventsByDay={new Map([[dayKey(day), [calendarEvent()]]])}
        onOpenEvent={noop}
      />,
    );

    expect(html).toContain("data-mobile-week-feed");
    expect(html).toContain("sticky top-0");
    expect(html).toContain("bg-(--content-fill)");
    expect(html).toContain("rounded-(--radius-panel)");
    expect(html).toContain("Wednesday, Dec 9");
    expect(html).toContain("• 1 event");
    expect(html).not.toContain("pb-(--mobile-scroll-pad)");
  });

  test("shows the full event detail in the sheet", async () => {
    const view = renderDom(
      <MobileEventSheet
        event={calendarEvent({ forecast: "3.1%", previous: "2.9%" })}
        onClose={noop}
      />,
    );

    const dialog = await view.findByRole("dialog");
    expect(within(dialog).getByText("CPI release")).toBeDefined();
    expect(within(dialog).getByText("Macro")).toBeDefined();
    expect(within(dialog).getByText("High impact")).toBeDefined();
    expect(within(dialog).getByText("3.1%")).toBeDefined();
    expect(within(dialog).getByText("2.9%")).toBeDefined();
    expect(within(dialog).getByText("12:00 PM")).toBeDefined();
  });

  test("gives an event row a flat touch-height row with compact type", () => {
    const html = renderMarkup(<MobileEventCard event={calendarEvent()} onSelect={noop} />);

    expect(html).toContain("min-h-[3.25rem]");
    expect(html).toContain("tabular-nums");
    expect(html).toContain("w-[3.75rem]");
    expect(html).toContain("whitespace-nowrap");
    expect(html).toContain("text-[0.6875rem]");
    expect(html).toContain("text-[0.8125rem]");
    expect(html).toContain("12:00 PM");
    expect(html).not.toContain("truncate");
    expect(html).not.toContain('data-role="card"');
  });
});
