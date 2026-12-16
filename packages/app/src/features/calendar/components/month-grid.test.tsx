/// <reference types="bun-types" />
import { afterEach, describe, expect, spyOn, test } from "bun:test";

import type { EconomicEvent } from "@0xsignal/shared";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";

import { dayKey, getMonthGridDays } from "../lib/date-utils";
import { MonthGrid } from "./month-grid";

const noop = (): void => {};

/** August 2026 starts on a Saturday and ends Monday the 31st, so the grid is the full six weeks. */
const SIX_WEEK_MONTH = new Date(2026, 7, 1);
const NO_EVENTS = new Map<string, EconomicEvent[]>();

function gridEvent(id: string): EconomicEvent {
  return {
    id,
    source: "bls",
    sourceEventId: id,
    title: id,
    country: "US",
    currency: "USD",
    category: "macro",
    impact: "medium",
    scheduledAt: SIX_WEEK_MONTH.toISOString(),
    allDay: false,
    period: null,
    forecast: null,
    previous: null,
    actual: null,
    revised: null,
    sourceUrl: null,
    attribution: "test",
    fetchedAt: new Date(2026, 0, 1).toISOString(),
  };
}

function trackedGridEvent(id: string, reads: { count: number }): EconomicEvent {
  const event = gridEvent(id);
  Object.defineProperty(event, "impact", {
    enumerable: true,
    get() {
      reads.count += 1;
      return "medium";
    },
  });
  return event;
}

function renderGrid(compact: boolean, eventsByDay: Map<string, EconomicEvent[]> = NO_EVENTS) {
  return renderDom(
    <MonthGrid
      compact={compact}
      days={getMonthGridDays(SIX_WEEK_MONTH)}
      monthDate={SIX_WEEK_MONTH}
      selectedDate={null}
      eventsByDay={eventsByDay}
      onSelectDate={noop}
    />,
  );
}

function dayButtons(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>("button[data-day]")];
}

afterEach(cleanup);

describe("month grid accessibility", () => {
  test("exposes the compact 42-day grid as six rows with one tab stop", () => {
    const view = renderGrid(true);
    const grid = view.getByRole("grid");

    expect(grid.getAttribute("aria-label")).toBe("Calendar month");
    expect(grid.getAttribute("aria-rowcount")).toBe("6");
    expect(grid.getAttribute("aria-colcount")).toBe("7");
    expect(view.getAllByRole("row")).toHaveLength(6);
    expect(view.getAllByRole("cell")).toHaveLength(42);
    expect(view.getAllByRole("row").every((row) => row.className.includes("contents"))).toBe(true);
    expect(grid.className).toContain("auto-rows-8");
    expect(grid.className).not.toContain("auto-rows-[");
  });

  test("renders compact dots only on days inside the visible month", () => {
    const days = getMonthGridDays(SIX_WEEK_MONTH);
    const leading = days[0];
    const inMonth = new Date(2026, 7, 1);
    if (leading === undefined) throw new Error("missing leading grid day");
    const eventsByDay = new Map<string, EconomicEvent[]>([
      [dayKey(leading), [gridEvent("leading")]],
      [dayKey(inMonth), [gridEvent("in-month")]],
    ]);

    const view = renderGrid(true, eventsByDay);

    expect(
      view.container.querySelectorAll('[data-state="out-of-month"] [data-density-dot]'),
    ).toHaveLength(0);
    expect(
      view.container.querySelectorAll('[data-state="default"] [data-density-dot]'),
    ).toHaveLength(1);
  });

  test("gives the desktop grid the same row, cell and tab-stop contract", () => {
    const view = renderGrid(false);
    const grid = view.getByRole("grid");

    expect(grid.getAttribute("aria-rowcount")).toBe("6");
    expect(grid.getAttribute("aria-colcount")).toBe("7");
    expect(view.getAllByRole("row")).toHaveLength(6);
    expect(view.getAllByRole("cell")).toHaveLength(42);
    const tabStops = dayButtons(view.container).filter(
      (button) => button.getAttribute("tabindex") === "0",
    );
    expect(tabStops).toHaveLength(1);
  });

  test("skips rebuilding cells when its props keep their identity", () => {
    const days = getMonthGridDays(SIX_WEEK_MONTH);
    const eventsByDay = new Map<string, EconomicEvent[]>();
    const getSpy = spyOn(eventsByDay, "get");
    const grid = (
      <MonthGrid
        compact
        days={days}
        monthDate={SIX_WEEK_MONTH}
        selectedDate={null}
        eventsByDay={eventsByDay}
        onSelectDate={noop}
      />
    );
    const view = renderDom(grid);
    const mountedGets = getSpy.mock.calls.length;
    expect(mountedGets).toBe(42);

    view.rerender(grid);

    expect(getSpy.mock.calls.length).toBe(mountedGets);
  });

  test("re-renders only the day cells whose selection changed", () => {
    const days = getMonthGridDays(SIX_WEEK_MONTH);
    const dayA = new Date(2026, 7, 10);
    const dayB = new Date(2026, 7, 11);
    const readsA = { count: 0 };
    const readsB = { count: 0 };
    const eventsByDay = new Map<string, EconomicEvent[]>([
      [dayKey(dayA), [trackedGridEvent("a", readsA)]],
      [dayKey(dayB), [trackedGridEvent("b", readsB)]],
    ]);
    const view = renderDom(
      <MonthGrid
        compact
        days={days}
        monthDate={SIX_WEEK_MONTH}
        selectedDate={null}
        eventsByDay={eventsByDay}
        onSelectDate={noop}
      />,
    );
    readsA.count = 0;
    readsB.count = 0;

    view.rerender(
      <MonthGrid
        compact
        days={days}
        monthDate={SIX_WEEK_MONTH}
        selectedDate={dayA}
        eventsByDay={eventsByDay}
        onSelectDate={noop}
      />,
    );

    expect(readsA.count).toBeGreaterThan(0);
    expect(readsB.count).toBe(0);
  });

  test("moves focus by a day or a week and keeps a single roving tab stop", () => {
    const view = renderGrid(true);
    const buttons = dayButtons(view.container);
    expect(buttons).toHaveLength(42);
    expect(buttons.filter((button) => button.getAttribute("tabindex") === "0")).toHaveLength(1);

    const start = buttons[10];
    const right = buttons[11];
    const down = buttons[18];
    if (start === undefined || right === undefined || down === undefined) {
      throw new Error("missing grid buttons");
    }

    start.focus();
    fireEvent.keyDown(start, { key: "ArrowRight" });

    expect(document.activeElement).toBe(right);
    expect(right.getAttribute("tabindex")).toBe("0");
    expect(start.getAttribute("tabindex")).toBe("-1");

    fireEvent.keyDown(right, { key: "ArrowDown" });

    expect(document.activeElement).toBe(down);
    expect(down.getAttribute("tabindex")).toBe("0");
    expect(right.getAttribute("tabindex")).toBe("-1");

    fireEvent.keyDown(down, { key: "ArrowUp" });

    expect(document.activeElement).toBe(right);
    expect(right.getAttribute("tabindex")).toBe("0");
    expect(down.getAttribute("tabindex")).toBe("-1");
  });

  test("Home and End jump to the week bounds around the focused day", () => {
    const view = renderGrid(true);
    const buttons = dayButtons(view.container);
    const start = buttons[10];
    const weekStart = buttons[7];
    const weekEnd = buttons[13];
    if (start === undefined || weekStart === undefined || weekEnd === undefined) {
      throw new Error("missing grid buttons");
    }

    start.focus();
    fireEvent.keyDown(start, { key: "Home" });

    expect(document.activeElement).toBe(weekStart);
    expect(weekStart.getAttribute("tabindex")).toBe("0");

    fireEvent.keyDown(weekStart, { key: "End" });

    expect(document.activeElement).toBe(weekEnd);
    expect(weekEnd.getAttribute("tabindex")).toBe("0");
    expect(weekStart.getAttribute("tabindex")).toBe("-1");
  });
});
