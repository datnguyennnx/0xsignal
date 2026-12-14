/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { EconomicEvent } from "@0xsignal/shared";
import { within } from "@testing-library/react";
import { addMonths } from "date-fns";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";

import { AppSidePanelProvider } from "@/components/app-side-panel";
import { SidePanelRegion } from "@/components/side-panel";

import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import { formatMonthTitle, formatRangeLabel } from "../lib/date-utils";

type View = ReturnType<typeof renderDom>;
type FormFactor = "compact" | "medium" | "expanded";

const noop = (): void => undefined;

const now = new Date();
const event: EconomicEvent = {
  id: "mobile-calendar-event",
  source: "bls",
  sourceEventId: "mobile-calendar-event",
  title: "CPI release",
  country: "US",
  currency: "USD",
  category: "macro",
  impact: "high",
  scheduledAt: new Date(now.getFullYear(), now.getMonth(), 10, 12).toISOString(),
  allDay: false,
  period: null,
  forecast: null,
  previous: null,
  actual: null,
  revised: null,
  sourceUrl: null,
  attribution: "test",
  fetchedAt: new Date(now.getFullYear(), 0, 1).toISOString(),
};
const events = [event];

const modules = {
  calendarData: await import("@/features/calendar/hooks/use-calendar-data"),
  calendarDay: await import("@/features/calendar/hooks/use-calendar-day"),
  formFactor: await import("@/lib/form-factor"),
  formFactorHook: await import("@/lib/form-factor/use-form-factor"),
};

let formFactor: FormFactor = "compact";
let scopes: ModuleStubScope[] = [];

const installStubs = (): void => {
  scopes = [
    stubModule(modules.calendarData, () => ({
      useCalendarEvents: () => ({
        state: { status: "ready", data: { events } },
        isFetching: false,
        refetch: noop,
      }),
    })),
    stubModule(modules.calendarDay, () => ({
      useCalendarDay: () => ({ state: { status: "ready", data: events }, onRetry: noop }),
    })),
    stubModule(modules.formFactor, () => ({ useFormFactor: () => formFactor })),
    stubModule(modules.formFactorHook, () => ({ useFormFactor: () => formFactor })),
  ];
};

installStubs();
const { CalendarPage } = await import("@/pages/calendar");

function pageTree(): ReactElement {
  return (
    <MemoryRouter initialEntries={["/calendar"]}>
      <AppSidePanelProvider>
        <CalendarPage />
        <SidePanelRegion />
      </AppSidePanelProvider>
    </MemoryRouter>
  );
}

const ORIGINAL_INNER_WIDTH = Object.getOwnPropertyDescriptor(window, "innerWidth");

function setCompactViewport(): void {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 390 });
}

function restoreViewport(): void {
  if (ORIGINAL_INNER_WIDTH === undefined) Reflect.deleteProperty(window, "innerWidth");
  else Object.defineProperty(window, "innerWidth", ORIGINAL_INNER_WIDTH);
}

const dayButtons = (view: View): HTMLElement[] => view.getAllByRole("button", { name: /^Select / });

function eventDayButton(view: View): HTMLElement {
  const button = dayButtons(view).find((candidate) =>
    (candidate.getAttribute("aria-label") ?? "").endsWith(", 1 event"),
  );
  if (button === undefined) throw new Error("no day cell with one event");
  return button;
}

beforeEach(() => {
  formFactor = "compact";
  setCompactViewport();
});

afterEach(() => {
  cleanup();
  restoreViewport();
});

afterAll(() => {
  for (const scope of scopes.splice(0)) scope.restore();
});

describe("mobile calendar", () => {
  test("renders the compact month view with the simplified header", () => {
    const view = renderDom(pageTree());

    const container = view.container.querySelector<HTMLElement>("[data-mobile-calendar]");
    expect(container).not.toBeNull();
    expect(view.container.querySelector("[data-mobile-calendar-header]")).not.toBeNull();
    expect(view.container.querySelectorAll("section[aria-label='Calendar events']")).toHaveLength(
      1,
    );
    expect(dayButtons(view).length).toBeGreaterThanOrEqual(28);
    const previous = view.getByRole("button", { name: "Previous period" });
    expect(previous.className).toContain("size-10");
    expect(Object.hasOwn(previous.dataset, "role")).toBe(false);
    expect(view.getByRole("button", { name: "Next period" }).className).toContain("size-10");
    expect(view.getByRole("button", { name: "Refresh" }).className).toContain("size-10");
    expect(view.getByRole("radio", { name: "Month" })).toBeDefined();
    expect(view.getByRole("radio", { name: "Week" })).toBeDefined();
    const track = view.container.querySelector<HTMLElement>('[data-slot="segmented"]');
    expect(track?.dataset.shape).toBe("capsule");
    expect(track?.className).toContain("h-10!");
    expect(view.getByText(formatMonthTitle(new Date()))).toBeDefined();
    expect(view.container.textContent).not.toContain(formatRangeLabel(new Date()));

    const grid = view.container.querySelector<HTMLElement>("[data-compact-month-rows]");
    expect(grid?.className).toContain("auto-rows-[2.625rem]");
    expect(grid?.className).not.toContain("flex-1");
    const swipe = view.container.querySelector<HTMLElement>("[data-mobile-month-swipe]");
    expect(swipe?.className ?? "").not.toContain("dvh");
    const agenda = view.container.querySelector<HTMLElement>("[data-mobile-day-agenda]");
    expect(agenda?.className ?? "").not.toContain("border-t");
    const seat = view.container.querySelector<HTMLElement>("[data-mobile-day-seat]");
    expect(seat?.className).toContain("rounded-(--radius-panel)");
    expect(seat?.className).toContain("bg-(--content-fill)");
    expect(seat?.className).toContain("shadow-(--content-shadow)");
  });

  test("opens the category filter as a compact sheet and applies the selection", async () => {
    const view = renderDom(pageTree());
    const trigger = view.getByRole("button", { name: "All" });
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");

    fireEvent.click(trigger);

    const sheet = await view.findByRole("dialog");
    expect(sheet.dataset.presentation).toBe("sheet");
    expect(sheet.dataset.detent).toBe("compact");
    expect(within(sheet).getByRole("radiogroup", { name: "Event category" })).toBeDefined();

    fireEvent.click(within(sheet).getByRole("radio", { name: "Crypto" }));

    expect(await view.findByRole("button", { name: "Crypto" })).toBeDefined();
    expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();
  });

  test("selects a day in the grid, then opens its event sheet from the agenda", async () => {
    const view = renderDom(pageTree());
    const day = eventDayButton(view);

    fireEvent.click(day);

    expect(view.queryByRole("dialog")).toBeNull();
    expect(day.getAttribute("aria-pressed")).toBe("true");

    const agenda = view.container.querySelector<HTMLElement>("[data-mobile-day-agenda]");
    if (agenda === null) throw new Error("no mobile day agenda");
    expect(within(agenda).getByText("CPI release")).toBeDefined();

    fireEvent.click(within(agenda).getByRole("button", { name: /CPI release/ }));

    const dialog = await view.findByRole("dialog");
    expect(within(dialog).getByText("CPI release")).toBeDefined();
    expect(within(dialog).getByText("Macro")).toBeDefined();
    expect(within(dialog).getByText("High impact")).toBeDefined();
    expect(day.getAttribute("aria-pressed")).toBe("true");
  });

  test("switches to Week mode and pages the strip without leaving the selected week", () => {
    const view = renderDom(pageTree());
    const day = eventDayButton(view);
    fireEvent.click(day);

    fireEvent.click(view.getByRole("radio", { name: "Week" }));

    const strip = view.container.querySelector<HTMLElement>("[data-mobile-week-strip]");
    const feed = view.container.querySelector<HTMLElement>("[data-mobile-week-feed]");
    const swiper = view.container.querySelector<HTMLElement>("[data-mobile-week-swipe]");
    expect(strip).not.toBeNull();
    expect(feed).not.toBeNull();
    expect(swiper).not.toBeNull();
    expect(view.container.querySelector("[data-compact-month-grid]")).toBeNull();
    expect(feed?.textContent).toContain("CPI release");
    expect(feed?.querySelector(".sticky")).not.toBeNull();

    const before = strip?.dataset.weekStart;
    if (swiper === null) throw new Error("no week swipe surface");
    fireEvent.pointerDown(swiper, { pointerId: 1, button: 0, clientX: 320, clientY: 200 });
    fireEvent.pointerUp(swiper, { pointerId: 1, button: 0, clientX: 80, clientY: 204 });

    expect(strip?.dataset.weekStart).not.toBe(before);
  });

  test("swipes the month grid to the next month", async () => {
    const view = renderDom(pageTree());
    const scroller = view.container.querySelector<HTMLElement>("[data-mobile-month-swipe]");
    if (scroller === null) throw new Error("no month swipe surface");
    expect(scroller.getAttribute("style") ?? "").toContain("touch-action");

    fireEvent.pointerDown(scroller, { pointerId: 1, button: 0, clientX: 320, clientY: 200 });
    fireEvent.pointerUp(scroller, { pointerId: 1, button: 0, clientX: 80, clientY: 204 });

    expect(await view.findByText(formatMonthTitle(addMonths(new Date(), 1)))).toBeDefined();
  });

  test("leaves the expanded presentation on the shared board", () => {
    formFactor = "expanded";
    const view = renderDom(pageTree());

    expect(view.container.querySelector("[data-mobile-calendar]")).toBeNull();
    expect(view.container.querySelector("[data-mobile-calendar-header]")).toBeNull();
    expect(view.container.querySelectorAll("section[aria-label='Calendar events']")).toHaveLength(
      1,
    );
    expect(dayButtons(view).length).toBeGreaterThanOrEqual(28);
  });

  test("keeps the desktop dropdown filter on expanded", () => {
    formFactor = "expanded";
    const view = renderDom(pageTree());

    expect(view.getByRole("button", { name: "All" }).getAttribute("aria-haspopup")).toBe("menu");
    expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();
  });
});
