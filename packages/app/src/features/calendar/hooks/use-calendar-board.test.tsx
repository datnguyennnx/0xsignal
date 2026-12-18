/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterAll, afterEach, describe, expect, test } from "bun:test";
import type {
  CalendarCategory,
  CalendarImpact,
  CalendarQuery,
  EconomicEvent,
} from "@0xsignal/shared";
import { addMonths, getDaysInMonth, isSameDay, isSameMonth, startOfMonth } from "date-fns";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";

import { act, cleanup, renderHook } from "@testing-library/react";

import { AppSidePanelProvider } from "@/components/app-side-panel";

import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import { formatMonthTitle } from "../lib/date-utils";

interface StubMeta {
  readonly anchor: Date;
  readonly category?: CalendarCategory[];
  readonly impact?: CalendarImpact[];
}

interface StubData {
  events: EconomicEvent[];
  meta?: StubMeta;
}

interface CapturedCall {
  query: CalendarQuery;
  options?: { meta?: StubMeta };
}

let stubData: StubData = { events: [] };
let captured: CapturedCall[] = [];
let scopes: ModuleStubScope[] = [];

function installStubs(): void {
  scopes = [
    stubModule(modules.calendarData, () => ({
      useCalendarEvents: (query: CalendarQuery, options?: { meta?: StubMeta }) => {
        captured.push({ query, ...(options === undefined ? {} : { options }) });
        return {
          data: stubData,
          state: { status: "ready", data: stubData },
          isFetching: false,
          refetch: () => Promise.resolve(),
        };
      },
    })),
  ];
}

const modules = {
  calendarData: await import("@/features/calendar/hooks/use-calendar-data"),
};

installStubs();

const { useCalendarBoard } = await import("./use-calendar-board");

function wrapper({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter initialEntries={["/calendar"]}>
      <AppSidePanelProvider>{children}</AppSidePanelProvider>
    </MemoryRouter>
  );
}

const renderBoard = () => renderHook(() => useCalendarBoard(), { wrapper });

/** The nearest future month with 31 days whose successor is shorter, so paging must clamp. */
function thirtyOneDayMonth(from: Date): Date {
  for (let offset = 1; offset <= 12; offset += 1) {
    const month = addMonths(startOfMonth(from), offset);
    if (getDaysInMonth(month) === 31 && getDaysInMonth(addMonths(month, 1)) < 31) return month;
  }
  throw new Error("no 31-day month with a shorter successor");
}

afterEach(() => {
  cleanup();
  captured = [];
  stubData = { events: [] };
});

afterAll(() => {
  for (const scope of scopes.splice(0)) scope.restore();
});

describe("the shared calendar board", () => {
  test("clamps the picked day-of-month when paging into a shorter month", () => {
    const { result } = renderBoard();
    const target = thirtyOneDayMonth(new Date());

    let guard = 0;
    while (!isSameMonth(result.current.anchor, target) && guard < 12) {
      act(() => result.current.nextMonth());
      guard += 1;
    }
    expect(isSameMonth(result.current.anchor, target)).toBe(true);
    expect(result.current.monthTitle).toBe(formatMonthTitle(target));

    act(() => result.current.pickDay(new Date(target.getFullYear(), target.getMonth(), 31)));
    expect(result.current.compactSelectedDate.getDate()).toBe(31);

    act(() => result.current.nextMonth());

    const shorter = addMonths(target, 1);
    expect(isSameMonth(result.current.anchor, shorter)).toBe(true);
    expect(isSameMonth(result.current.compactSelectedDate, shorter)).toBe(true);
    expect(result.current.compactSelectedDate.getDate()).toBe(getDaysInMonth(shorter));
    expect(result.current.compactSelectedDate.getDate()).not.toBe(1);
  });

  test("Today re-selects today after paging away", () => {
    const { result } = renderBoard();
    act(() => result.current.nextMonth());

    act(() => result.current.goToToday());

    expect(isSameDay(result.current.compactSelectedDate, result.current.today)).toBe(true);
    expect(isSameMonth(result.current.anchor, result.current.today)).toBe(true);
  });

  test("names the month and empty state from the painted data's meta", () => {
    const painted = addMonths(startOfMonth(new Date()), -1);
    stubData = { events: [], meta: { anchor: painted, category: ["fx"] } };

    const { result } = renderBoard();

    expect(result.current.monthTitle).toBe(formatMonthTitle(painted));
    expect(result.current.monthTitle).not.toBe(formatMonthTitle(result.current.anchor));
    expect(result.current.emptyCopy.title).toBe("No FX events this month");
    expect(captured.at(-1)?.query.category).toBeUndefined();
  });

  test("uses the unfiltered empty copy when no category filter is active", () => {
    const { result } = renderBoard();

    expect(result.current.emptyCopy.title).toBe(`No events in ${result.current.monthTitle}`);
    expect(result.current.emptyCopy.description).toBe("Nothing is scheduled for this month.");
    expect(result.current.emptyCopy.action).toBeUndefined();
  });

  test("sends the impact filter with the month query and its meta", () => {
    const { result } = renderBoard();

    act(() => result.current.setImpact("high"));

    expect(captured.at(-1)?.query.impact).toEqual(["high"]);
    expect(captured.at(-1)?.options?.meta?.impact).toEqual(["high"]);
  });
});
