/// <reference types="bun-types" />
import { afterEach, describe, expect, test } from "bun:test";
import type { EconomicEvent } from "@0xsignal/shared";
import { within } from "@testing-library/react";

import { cleanup, fireEvent, renderDom, renderMarkup } from "../../../../test/render";

import { CalendarMonthGridSkeleton } from "../components/calendar-month-grid-skeleton";
import { MonthGrid } from "../components/month-grid";
import { dayKey } from "../lib/date-utils";

import { MobileDayAgenda, MobileWeekAgenda } from "./mobile-day-agenda";
import { MobileEventSheet } from "./mobile-event-sheet";
import { MobileWeekStrip } from "./mobile-week-strip";

const noop = (): void => {};

afterEach(cleanup);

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
  test("lays the compact month flat with one pill and three uniform dots", () => {
    const day = new Date(2026, 11, 9);
    const events = Array.from({ length: 5 }, (_, index) =>
      calendarEvent({ id: `event-${index}`, title: `Event ${index}` }),
    );
    const view = renderDom(
      <MonthGrid
        compact
        days={[day]}
        monthDate={day}
        selectedDate={day}
        eventsByDay={new Map([[dayKey(day), events]])}
        onSelectDate={noop}
      />,
    );

    const grid = view.container.querySelector<HTMLElement>("[data-compact-month-rows]");
    expect(view.container.querySelector("[data-compact-month-grid]")).not.toBeNull();
    expect(grid?.className).toContain("auto-rows-8");
    expect(grid?.className).not.toContain("auto-rows-fr");
    expect(grid?.className).not.toContain("auto-rows-[minmax");

    const dots = [...view.container.querySelectorAll<HTMLElement>("[data-density-dot]")];
    expect(dots).toHaveLength(3);
    expect(new Set(dots.map((dot) => dot.className)).size).toBe(1);
    expect(dots[0]?.className).toContain("size-0.75");
    expect(dots.some((dot) => dot.className.includes("opacity-"))).toBe(false);

    expect(view.container.textContent).not.toContain("+");
    expect(view.getByRole("button", { name: /^Select / }).getAttribute("aria-label")).toContain(
      ", 5 events",
    );
    expect(view.container.querySelector('[data-state="selected"]')).not.toBeNull();
    expect(view.container.querySelector(".size-6")).not.toBeNull();
    expect(view.container.querySelector(".size-8")).toBeNull();
    expect(view.container.querySelector("[data-role='card']")).toBeNull();
  });

  test("compact month loading skeleton reserves the agenda seat below the flat grid", () => {
    const days = Array.from({ length: 35 }, (_, index) => new Date(2026, 11, 1 + index));
    const view = renderDom(<CalendarMonthGridSkeleton days={days} compact />);
    const root = view.container.querySelector("output");

    expect(root?.className).toContain("gap-(--space-2)");
    expect(root?.className).not.toContain("gap-1.5");
    const seat = view.container.querySelector<HTMLElement>("[data-mobile-day-seat]");
    expect(seat).not.toBeNull();
    expect(seat!.className).toContain("rounded-(--radius-panel)");
    expect(seat!.className).toContain("bg-(--content-fill)");
    expect(seat!.className).toContain("shadow-(--content-shadow)");
    expect(seat!.className).toContain("min-h-36");
    expect(view.container.querySelectorAll("[data-calendar-skeleton-cell]")).toHaveLength(35);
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
    expect(html).toContain("overflow-hidden");
    expect(html).not.toContain("border-t");
    expect(html).toContain("Wednesday, Dec 9");
    expect(html).toContain("text-(length:--sheet-title)");
    expect(html).toContain("text-(length:--text-body)");
    expect(html).toContain("data-agenda-summary");
    expect(html).toContain("1 event · 1 high");
    expect(html).toContain('aria-label="1 event, 1 high impact"');
    expect(html).toContain("CPI release");
    expect(html).toContain("12:00 PM");
    expect(html).toContain("Macro");
    expect(html).toContain("High impact");
    expect(html).toContain("min-h-10");
    expect(html).toContain("text-(length:--text-data)");
    expect(html).toContain("w-10");
    expect(html).toContain("size-5");
    expect(html).toContain("size-1");
    expect(html).toContain("active:bg-(--control-active-bg)");
    expect(html).not.toContain("border-(--border-subtle)");
    expect(html).not.toContain("border-b");
    expect(html).not.toContain("max-h-full");
    expect(html).not.toContain("overflow-y-auto");
    expect(html).not.toContain("overscroll-contain");
    expect(html).not.toContain("pb-(--mobile-scroll-pad)");
    expect(html).not.toContain("Details");
    expect(html).not.toContain(">Today<");
    expect(html).not.toContain('data-role="card"');
  });

  test("summarises exactly the events it renders and re-derives when they change", () => {
    const day = new Date(2026, 11, 9);
    const view = renderDom(
      <MobileDayAgenda
        date={day}
        events={[
          calendarEvent({ id: "high-a", impact: "high" }),
          calendarEvent({ id: "high-b", impact: "high" }),
          calendarEvent({ id: "low-a", impact: "low" }),
        ]}
        nextEventDate={null}
        onSelectDate={noop}
        onOpenEvent={noop}
      />,
    );

    const summary = view.container.querySelector<HTMLElement>("[data-agenda-summary]");
    expect(summary?.textContent).toBe("3 events · 2 high · 1 low");
    expect(summary?.getAttribute("aria-label")).toBe("3 events, 2 high impact, 1 low impact");

    view.rerender(
      <MobileDayAgenda
        date={day}
        events={[calendarEvent({ id: "medium-a", impact: "medium" })]}
        nextEventDate={null}
        onSelectDate={noop}
        onOpenEvent={noop}
      />,
    );

    expect(view.container.querySelector("[data-agenda-summary]")?.textContent).toBe(
      "1 event · 1 medium",
    );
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

    expect(view.getByText("No events")).toBeDefined();
    expect(view.container.textContent).not.toContain("0 events");
    expect(view.container.querySelector("[data-agenda-summary]")?.getAttribute("aria-label")).toBe(
      "No events",
    );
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
    expect(html).toContain("overflow-hidden");
    expect(html).toContain("text-(length:--sheet-title)");
    expect(html).toContain("text-(length:--text-body)");
    expect(html).toContain("Wednesday, Dec 9");
    expect(html).toContain("• 1 event");
    expect(html).not.toContain("border-b");
    expect(html).not.toContain("overflow-y-auto");
    expect(html).not.toContain("overscroll-contain");
    expect(html).not.toContain("max-h-full");
    expect(html).not.toContain("pb-(--mobile-scroll-pad)");
  });

  test("skips the week agenda when its inputs keep their identity", () => {
    const day = new Date(2026, 11, 9);
    const reads = { count: 0 };
    const event = calendarEvent();
    Object.defineProperty(event, "impact", {
      enumerable: true,
      get() {
        reads.count += 1;
        return "high";
      },
    });
    const days = [day];
    const eventsByDay = new Map([[dayKey(day), [event]]]);
    const view = renderDom(
      <MobileWeekAgenda days={days} eventsByDay={eventsByDay} onOpenEvent={noop} />,
    );
    const mountedReads = reads.count;
    expect(mountedReads).toBeGreaterThan(0);

    view.rerender(<MobileWeekAgenda days={days} eventsByDay={eventsByDay} onOpenEvent={noop} />);

    expect(reads.count).toBe(mountedReads);
  });

  test("gives the week strip the same uniform dots", () => {
    const days = Array.from({ length: 7 }, (_, index) => new Date(2026, 11, 6 + index));
    const day = days[3] ?? new Date(2026, 11, 9);
    const events = Array.from({ length: 5 }, (_, index) =>
      calendarEvent({ id: `strip-${index}`, impact: index === 0 ? "low" : "high" }),
    );
    const view = renderDom(
      <MobileWeekStrip
        days={days}
        monthDate={new Date(2026, 11, 1)}
        today={new Date(2026, 11, 6)}
        selectedDate={day}
        eventsByDay={new Map([[dayKey(day), events]])}
        onSelectDate={noop}
      />,
    );

    const strip = view.container.querySelector<HTMLElement>("[data-mobile-week-strip]");
    if (strip === null) throw new Error("no week strip");
    const dots = [...strip.querySelectorAll("span")].filter((span) =>
      span.className.includes("size-0.75"),
    );
    expect(dots).toHaveLength(3);
    expect(new Set(dots.map((dot) => dot.className)).size).toBe(1);
    expect(strip.textContent).not.toContain("+");

    const pressed = strip.querySelector<HTMLElement>('button[aria-pressed="true"]');
    if (pressed === null) throw new Error("no pressed day");
    expect(pressed.getAttribute("aria-label")).toContain(", 5 events");
    expect(pressed.querySelector(".size-7")).not.toBeNull();
    expect(pressed.querySelector(".size-8")).toBeNull();

    for (const day of strip.querySelectorAll<HTMLElement>("button")) {
      expect(day.className).toContain("hit-area");
      expect(day.className).not.toContain("min-h-11");
    }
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
    expect(dialog.innerHTML).toContain("size-1");
    expect(dialog.innerHTML).toContain("text-destructive");
    const sheetContent = dialog.querySelector("[data-mobile-event-sheet]");
    expect(sheetContent?.innerHTML).not.toContain("border-b");
  });
});
