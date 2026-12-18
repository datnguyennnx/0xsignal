/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { CalendarQuery, EconomicEvent } from "@0xsignal/shared";
import { act, within } from "@testing-library/react";
import { addMonths } from "date-fns";
import type { ReactElement } from "react";
import { MemoryRouter, useLocation } from "react-router";

import { AppSidePanelProvider } from "@/components/app-side-panel";
import { SidePanelRegion } from "@/components/side-panel";

import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import { dayKey, formatDayHeading, formatMonthTitle } from "../lib/date-utils";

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
  dateUtils: await import("@/features/calendar/lib/date-utils"),
  formFactor: await import("@/lib/form-factor"),
  formFactorHook: await import("@/lib/form-factor/use-form-factor"),
};

let formFactor: FormFactor = "compact";
let scopes: ModuleStubScope[] = [];
let eventsByDayCalls = 0;
let lastCalendarQuery: CalendarQuery | null = null;
const originalToEventsByDay = modules.dateUtils.toEventsByDay;

const installStubs = (): void => {
  scopes = [
    stubModule(modules.calendarData, () => ({
      useCalendarEvents: (query: CalendarQuery) => {
        lastCalendarQuery = query;
        return {
          state: { status: "ready", data: { events } },
          isFetching: false,
          refetch: noop,
        };
      },
    })),
    stubModule(modules.calendarDay, () => ({
      useCalendarDay: () => ({ state: { status: "ready", data: events }, onRetry: noop }),
    })),
    stubModule(modules.dateUtils, () => ({
      toEventsByDay: (calendarEvents: EconomicEvent[]) => {
        eventsByDayCalls += 1;
        return originalToEventsByDay(calendarEvents);
      },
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
        <LocationSearch />
      </AppSidePanelProvider>
    </MemoryRouter>
  );
}

function LocationSearch(): ReactElement {
  const location = useLocation();
  return <output data-testid="location-search">{location.search}</output>;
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

const settle = async (): Promise<void> => {
  await act(async () => {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  });
};

beforeEach(() => {
  formFactor = "compact";
  eventsByDayCalls = 0;
  lastCalendarQuery = null;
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
    const header = view.container.querySelector<HTMLElement>("[data-mobile-calendar-header]");
    expect(header).not.toBeNull();
    expect(header?.className).not.toContain("bg-(--surface-canvas)");
    expect(header?.className).not.toContain("backdrop-blur");
    expect(header?.querySelectorAll("[data-material]")).toHaveLength(0);
    expect(view.container.querySelectorAll("section[aria-label='Calendar events']")).toHaveLength(
      1,
    );
    expect(dayButtons(view).length).toBeGreaterThanOrEqual(28);
    const previous = view.getByRole("button", { name: "Previous period" });
    expect(previous.dataset.role).toBe("control");
    expect(previous.dataset.shape).toBe("circle");
    expect("material" in previous.dataset).toBe(false);
    expect(previous.className).toContain("hit-area");
    for (const name of ["Next period", "Refresh"]) {
      const button = view.getByRole("button", { name });
      expect(button.dataset.role).toBe("control");
      expect("material" in button.dataset).toBe(false);
      expect(button.className).toContain("hit-area");
    }
    const today = view.getByRole("button", { name: "Today" });
    expect(today.dataset.role).toBe("control");
    expect("material" in today.dataset).toBe(false);
    const filterTrigger = view.getByRole("button", { name: "All" });
    expect(filterTrigger.dataset.role).toBe("control");
    expect("material" in filterTrigger.dataset).toBe(false);
    expect(filterTrigger.closest("[data-mobile-glass-pill]")).toBeNull();
    expect(view.getByRole("radio", { name: "Month" })).toBeDefined();
    expect(view.getByRole("radio", { name: "Week" })).toBeDefined();
    const track = view.container.querySelector<HTMLElement>('[data-slot="segmented"]');
    expect(track?.dataset.shape).toBe("capsule");
    expect(track?.dataset.role).toBe("well");
    expect("material" in (track?.dataset ?? {})).toBe(false);
    expect(track?.className).toContain("bg-(--segmented-track-fill)");
    expect(track?.className).toContain("h-control");
    const indicator = view.container.querySelector<HTMLElement>(
      '[data-slot="segmented-indicator"]',
    );
    expect(indicator?.dataset.role).toBe("control");
    expect(Object.hasOwn(indicator?.dataset ?? {}, "material")).toBe(false);
    expect(view.getByText(formatMonthTitle(new Date()))).toBeDefined();
    expect(view.container.textContent).not.toContain(" – ");

    const grid = view.container.querySelector<HTMLElement>("[data-compact-month-rows]");
    expect(grid?.className).toContain("auto-rows-8");
    expect(grid?.className).not.toContain("flex-1");
    const swipe = view.container.querySelector<HTMLElement>("[data-mobile-month-swipe]");
    expect(swipe?.className ?? "").not.toContain("dvh");
    const agenda = view.container.querySelector<HTMLElement>("[data-mobile-day-agenda]");
    expect(agenda?.className ?? "").not.toContain("border-t");
    const seat = view.container.querySelector<HTMLElement>("[data-mobile-day-seat]");
    expect(seat?.className).toContain("rounded-(--radius-panel)");
    expect(seat?.className).toContain("bg-(--content-fill)");
    expect(seat?.className).toContain("shadow-(--content-shadow)");
    expect(seat?.className).toContain("overflow-hidden");
  });

  test("opens the category filter as one card sheet with both labelled groups", async () => {
    const view = renderDom(pageTree());
    const trigger = view.getByRole("button", { name: "All" });
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(trigger);

    const dialog = await view.findByRole("dialog");
    expect(dialog.dataset.presentation).toBe("sheet");
    expect(dialog.dataset.sheet).toBe("calendar-filter");
    expect(dialog.dataset.detent).toBe("medium");
    expect(dialog.querySelector("[data-sheet-drag-handle]")).not.toBeNull();
    expect(document.querySelectorAll("[data-overlay-backdrop]")).toHaveLength(1);
    expect(within(dialog).queryByRole("button", { name: "Close" })).toBeNull();
    expect(dialog.querySelector('[data-slot="sheet-header-close"]')).toBeNull();
    expect(view.queryByRole("menu")).toBeNull();

    const category = within(dialog).getByRole("radiogroup", { name: "Category" });
    expect(category.querySelectorAll("[data-category-dot]")).toHaveLength(4);
    for (const option of ["All", "Macro", "FX", "Crypto"]) {
      expect(within(category).getByRole("radio", { name: option })).toBeDefined();
    }
    const allRadio = within(category).getByRole("radio", { name: "All" }) as HTMLInputElement;
    expect(allRadio.checked).toBe(true);
    const allCard = allRadio.closest<HTMLElement>('[data-slot="choice-card"]');
    expect(allCard?.dataset.slot).toBe("choice-card");
    expect(allCard?.dataset.selected).toBe("true");
    expect(allCard?.className).toContain("border-(--choice-card-border-selected)");
    expect(allCard?.className).toContain("bg-(--choice-card-fill-selected)");
    expect(allCard?.className).not.toContain("backdrop-blur");
    expect(allCard?.querySelector('[data-slot="choice-card-check"]')).toBeNull();
    expect(
      within(category)
        .getByRole("radio", { name: "Crypto" })
        .closest<HTMLElement>('[data-slot="choice-card"]')
        ?.querySelector("[data-category-dot='crypto']")?.className,
    ).toContain("--data-series-3");

    const impact = within(dialog).getByRole("radiogroup", { name: "Impact" });
    for (const option of ["All impacts", "High", "Medium", "Low"]) {
      expect(within(impact).getByRole("radio", { name: option })).toBeDefined();
    }
    expect(
      (within(impact).getByRole("radio", { name: "All impacts" }) as HTMLInputElement).checked,
    ).toBe(true);

    fireEvent.click(within(category).getByRole("radio", { name: "Crypto" }));
    await settle();

    const cryptoTrigger = view.getByRole("button", { name: "Crypto" });
    expect(cryptoTrigger.getAttribute("aria-expanded")).toBe("true");
    const appliedDialog = view.getByRole("dialog");
    const cryptoRadio = within(appliedDialog).getByRole("radio", {
      name: "Crypto",
    }) as HTMLInputElement;
    expect(cryptoRadio.checked).toBe(true);
    expect(cryptoRadio.closest<HTMLElement>('[data-slot="choice-card"]')?.dataset.selected).toBe(
      "true",
    );
    expect(
      (within(appliedDialog).getByRole("radio", { name: "All" }) as HTMLInputElement).checked,
    ).toBe(false);

    fireEvent.click(within(appliedDialog).getByRole("radio", { name: "High" }));
    await settle();

    const combinedTrigger = view.getByRole("button", { name: "Crypto · High" });
    expect(combinedTrigger.getAttribute("aria-expanded")).toBe("true");
    expect(view.getByRole("dialog")).toBeDefined();
    expect(view.getByTestId("location-search").textContent).toBe("?category=crypto&impact=high");
    expect(lastCalendarQuery?.category).toEqual(["crypto"]);
    expect(lastCalendarQuery?.impact).toEqual(["high"]);

    fireEvent.click(view.getByRole("button", { name: "Done" }));
    await settle();

    expect(view.queryByRole("dialog")).toBeNull();
    expect(view.queryByRole("menu")).toBeNull();
    expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();
    expect(document.activeElement).toBe(combinedTrigger);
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
    expect(within(agenda).getByText("1 event · 1 high")).toBeDefined();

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

    if (strip === null) throw new Error("no week strip");
    const pressed = within(strip)
      .getAllByRole("button")
      .filter((button) => button.getAttribute("aria-pressed") === "true");
    expect(pressed).toHaveLength(1);
    expect(pressed[0]?.getAttribute("aria-label")).toBe(day.getAttribute("aria-label"));

    const before = strip.dataset.weekStart;
    if (swiper === null) throw new Error("no week swipe surface");
    fireEvent.pointerDown(swiper, { pointerId: 1, button: 0, clientX: 320, clientY: 200 });
    fireEvent.pointerUp(swiper, { pointerId: 1, button: 0, clientX: 80, clientY: 204 });

    expect(strip.dataset.weekStart).not.toBe(before);

    fireEvent.click(view.getByRole("radio", { name: "Month" }));
    expect(eventDayButton(view).getAttribute("aria-pressed")).toBe("true");
  });

  test("reuses the derived day map across selection and mode changes", () => {
    const view = renderDom(pageTree());
    const mountedCalls = eventsByDayCalls;
    expect(mountedCalls).toBeGreaterThan(0);

    fireEvent.click(eventDayButton(view));
    fireEvent.click(view.getByRole("radio", { name: "Week" }));
    fireEvent.click(view.getByRole("radio", { name: "Month" }));

    expect(eventsByDayCalls).toBe(mountedCalls);
  });

  test("Today returns the selection to today after picking another day", () => {
    const view = renderDom(pageTree());
    fireEvent.click(eventDayButton(view));

    fireEvent.click(view.getByRole("button", { name: "Today" }));

    const agenda = view.container.querySelector<HTMLElement>("[data-mobile-day-agenda]");
    if (agenda === null) throw new Error("no mobile day agenda");
    expect(within(agenda).getByRole("heading", { level: 2 }).textContent).toBe(
      formatDayHeading(new Date()),
    );
    expect(
      view.container
        .querySelector(`[data-day="${dayKey(new Date())}"]`)
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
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

  test("keeps the desktop dropdown filter on expanded with both filter groups", async () => {
    formFactor = "expanded";
    const view = renderDom(pageTree());

    const trigger = view.getByRole("button", { name: "All" });
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();

    fireEvent.pointerDown(trigger, { button: 0, pointerId: 1 });
    fireEvent.mouseDown(trigger, { button: 0 });
    fireEvent.click(trigger);

    const menu = await view.findByRole("menu");
    expect(within(menu).getByText("Impact")).toBeDefined();
    for (const option of ["Macro", "FX", "Crypto"]) {
      expect(within(menu).getByRole("menuitemradio", { name: option })).toBeDefined();
    }
    for (const option of ["All impacts", "High", "Medium", "Low"]) {
      expect(within(menu).getByRole("menuitemradio", { name: option })).toBeDefined();
    }
    const desktopMacro = within(menu).getByRole("menuitemradio", { name: "Macro" });
    expect(desktopMacro.className).not.toContain("min-h-8");
    expect(desktopMacro.className).not.toContain("data-checked:bg-(--state-pressed-tint)");
    expect(desktopMacro.querySelector('[data-slot="calendar-filter-check"]')).toBeNull();

    const highOption = within(menu).getByRole("menuitemradio", { name: "High" });
    fireEvent.pointerDown(highOption, { button: 0, pointerId: 1 });
    fireEvent.click(highOption);

    expect(await view.findByRole("button", { name: "All · High" })).toBeDefined();
    await settle();
    expect(view.getByTestId("location-search").textContent).toBe("?impact=high");
    expect(lastCalendarQuery?.category).toBeUndefined();
    expect(lastCalendarQuery?.impact).toEqual(["high"]);
  });
});
