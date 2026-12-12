/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { EconomicEvent } from "@0xsignal/shared";
import { within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";

import { AppSidePanelProvider } from "@/components/app-side-panel";
import { SidePanelRegion } from "@/components/side-panel";

import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../../test/render";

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
  test("renders the shared month grid inside the compact frame", () => {
    const view = renderDom(pageTree());

    expect(view.container.querySelector("[data-mobile-calendar]")).not.toBeNull();
    expect(view.container.querySelectorAll("section[aria-label='Calendar events']")).toHaveLength(
      1,
    );
    expect(dayButtons(view).length).toBeGreaterThanOrEqual(28);
    expect(view.getByRole("button", { name: "Previous period" })).toBeDefined();
    expect(view.getByRole("button", { name: "Next period" })).toBeDefined();
  });

  test("gives the compact month surface the vertical scroller", () => {
    const view = renderDom(pageTree());
    const frame = view.container.querySelector<HTMLElement>("[data-mobile-calendar]")!;

    expect(frame.className).toContain("min-h-0");
    expect(frame.className).toContain("flex-1");
    expect(frame.className).not.toContain("h-full");
    expect(frame.className).toContain("[&_section>output+div]:overflow-y-auto!");

    const surface = view.container.querySelector<HTMLElement>(
      "[data-mobile-calendar] section[aria-label='Calendar events'] > output + div",
    );
    expect(surface).not.toBeNull();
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

  test("opens the existing day sheet with the selected day's events", async () => {
    const view = renderDom(pageTree());
    const day = eventDayButton(view);

    fireEvent.click(day);

    const dialog = await view.findByRole("dialog");
    expect(
      document.querySelector<HTMLElement>('[data-slot="side-panel-region"]')?.dataset.layout,
    ).toBe("sheet");
    expect(await within(dialog).findByText("CPI release")).toBeDefined();
    expect(day.getAttribute("aria-pressed")).toBe("true");
  });

  test("leaves the expanded presentation on the shared board", () => {
    formFactor = "expanded";
    const view = renderDom(pageTree());

    expect(view.container.querySelector("[data-mobile-calendar]")).toBeNull();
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
