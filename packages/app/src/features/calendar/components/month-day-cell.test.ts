/// <reference types="bun-types" />
import { afterEach, describe, expect, test } from "bun:test";
import { createElement } from "react";

import type { CalendarImpact, EconomicEvent } from "@0xsignal/shared";

import { cleanup, renderDom } from "../../../../test/render";

import { MonthDayCell } from "./month-day-cell";

const noop = (): void => {};

const event = (id: string, impact: CalendarImpact = "medium"): EconomicEvent => ({
  id,
  source: "bls",
  sourceEventId: id,
  title: id,
  country: "US",
  currency: "USD",
  category: "macro",
  impact,
  scheduledAt: new Date(2026, 10, 9, 12).toISOString(),
  allDay: false,
  period: null,
  forecast: null,
  previous: null,
  actual: null,
  revised: null,
  sourceUrl: null,
  attribution: "test",
  fetchedAt: new Date(2026, 0, 1).toISOString(),
});

function renderCell(events: EconomicEvent[], onSelect = noop) {
  return renderDom(
    createElement(MonthDayCell, {
      date: new Date(2026, 10, 9),
      events,
      isCurrentMonth: true,
      isToday: false,
      isSelected: false,
      onSelect,
    }),
  );
}

function renderCompactCell(
  events: EconomicEvent[],
  flags: { isSelected?: boolean; isToday?: boolean; isCurrentMonth?: boolean } = {},
) {
  return renderDom(
    createElement(MonthDayCell, {
      date: new Date(2026, 10, 9),
      events,
      isCurrentMonth: flags.isCurrentMonth ?? true,
      isToday: flags.isToday ?? false,
      isSelected: flags.isSelected ?? false,
      onSelect: noop,
      compact: true,
    }),
  );
}

afterEach(cleanup);

describe("a month day cell", () => {
  if (typeof document === "undefined") {
    test("fails loudly because the DOM is missing", () => {
      throw new Error(
        "month-day-cell tests need a DOM; test/setup did not install happy-dom. Fail instead of skipping.",
      );
    });
    return;
  }

  test("keeps three chip slots and labels the rest as overflow", () => {
    let selected = 0;
    const view = renderCell(
      ["a", "b", "c", "d", "e"].map((id) => event(id)),
      () => {
        selected += 1;
      },
    );

    const chips = [...view.container.querySelectorAll("[title]")].map((chip) =>
      chip.getAttribute("title"),
    );
    expect(chips).toEqual(["a", "b", "c"]);

    const overflow = view.getByRole("button", { name: /show 2 more events/i });
    expect(overflow.textContent).toBe("+2 more");

    overflow.click();
    expect(selected).toBe(1);
  });

  test("renders no overflow control when every event fits", () => {
    const view = renderCell([event("a")]);

    expect(view.container.querySelectorAll("[title]")).toHaveLength(1);
    expect(view.container.textContent).not.toContain("more");
  });

  test("caps the compact density at three impact-tinted dots with no overflow text", () => {
    const view = renderCompactCell([
      event("a", "low"),
      event("b", "high"),
      event("c", "medium"),
      event("d", "low"),
      event("e", "low"),
    ]);

    const dots = [...view.container.querySelectorAll<HTMLElement>("[data-density-dot]")];
    expect(dots).toHaveLength(3);
    expect(dots[0]?.className).toContain("size-0.75");
    expect(dots[0]?.className).toContain("bg-current");
    expect(new Set(dots.map((dot) => dot.className)).size).toBe(1);
    expect(dots[0]?.parentElement?.className).toContain("text-destructive");
    expect(dots[0]?.parentElement?.className).toContain("gap-0.5");
    expect(view.container.textContent).not.toContain("+");
    expect(view.container.textContent).not.toContain("more");
    expect(view.getByRole("button", { name: /^Select / }).getAttribute("aria-label")).toContain(
      ", 5 events",
    );
    expect(view.container.querySelector("[data-role='card']")).toBeNull();
    expect(view.container.querySelector("[data-role='control']")).toBeNull();
  });

  test("tones compact dots by the day's highest impact", () => {
    const medium = renderCompactCell([event("a", "low"), event("b", "medium")]);
    expect(
      medium.container.querySelector("[data-density-dot]")?.parentElement?.className,
    ).toContain("text-info");

    const low = renderCompactCell([event("a", "low")]);
    expect(low.container.querySelector("[data-density-dot]")?.parentElement?.className).toContain(
      "text-muted-foreground",
    );
  });

  test("renders one dot per event up to three with no overflow text", () => {
    const view = renderCompactCell(["a", "b", "c"].map((id) => event(id)));

    expect(view.container.querySelectorAll("[data-density-dot]")).toHaveLength(3);
    expect(view.getByRole("button", { name: /^Select / }).getAttribute("aria-label")).toContain(
      ", 3 events",
    );
    expect(view.container.textContent).not.toContain("+");
    expect(view.container.textContent).not.toContain("more");
  });

  test("omits dots on adjacent-month days", () => {
    const view = renderCompactCell(
      ["a", "b"].map((id) => event(id)),
      { isCurrentMonth: false },
    );

    expect(view.container.querySelectorAll("[data-density-dot]")).toHaveLength(0);
    expect(view.container.querySelector("[data-day-number]")?.className).toContain(
      "text-muted-foreground",
    );
  });

  test("paints one selected pill and keeps today on the accent ink", () => {
    const selected = renderCompactCell([], { isSelected: true });
    expect(selected.getByRole("button", { name: /^Select / }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(selected.container.querySelector("[data-day-number]")?.className).toContain(
      "bg-(--selected-fill)",
    );
    expect(selected.container.querySelector("[data-day-number]")?.className).toContain(
      "rounded-full",
    );
    expect(selected.container.querySelector("[data-day-number]")?.className).toContain("size-6");
    expect(selected.container.querySelector("[data-day-number]")?.className).not.toContain(
      "size-8",
    );
    expect(selected.container.querySelector("[data-day-number]")?.className).toContain(
      "text-(length:--sheet-title)",
    );

    const today = renderCompactCell([], { isToday: true });
    expect(today.container.querySelector<HTMLElement>("[data-state]")?.dataset.state).toBe("today");
    expect(today.container.querySelector("[data-day-number]")?.className).toContain(
      "text-(--selected-ink)",
    );
    expect(today.container.querySelector("[data-day-number]")?.className).not.toContain(
      "text-info",
    );

    const outside = renderCompactCell([], { isCurrentMonth: false });
    expect(outside.container.querySelector<HTMLElement>("[data-state]")?.dataset.state).toBe(
      "out-of-month",
    );
    expect(outside.container.querySelector("[data-day-number]")?.className).toContain(
      "text-muted-foreground",
    );
  });
});
