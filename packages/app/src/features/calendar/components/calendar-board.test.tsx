/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { renderMarkup } from "../../../../test/render";

import { CalendarMonthGridSkeleton } from "./calendar-month-grid-skeleton";

const count = (haystack: string, needle: string): number => haystack.split(needle).length - 1;

describe("calendar month-grid skeleton", () => {
  test("reserves the weekday header and one cell per grid day", () => {
    const days = Array.from({ length: 35 }, (_, index) => new Date(2026, 0, index + 1));
    const html = renderMarkup(<CalendarMonthGridSkeleton days={days} />);

    expect(count(html, "data-calendar-skeleton-head")).toBe(7);
    expect(count(html, "data-calendar-skeleton-cell")).toBe(35);
    expect(count(html, "grid-cols-7")).toBe(2);
  });

  test("matches the desktop header's padded label line box", () => {
    const html = renderMarkup(
      <CalendarMonthGridSkeleton
        days={Array.from({ length: 7 }, (_, i) => new Date(2026, 0, i + 1))}
      />,
    );

    expect(count(html, "px-1 py-1")).toBe(7);
    expect(html).toContain("h-[1lh]");
    expect(html).toContain("type-label");
  });

  test("compact skeleton uses the flat grid gap and reserves the agenda seat", () => {
    const days = Array.from({ length: 35 }, (_, index) => new Date(2026, 0, index + 1));
    const html = renderMarkup(<CalendarMonthGridSkeleton days={days} compact />);

    expect(count(html, "data-calendar-skeleton-head")).toBe(7);
    expect(count(html, "data-calendar-skeleton-cell")).toBe(35);
    expect(html).toContain("gap-(--space-2)");
    expect(html).not.toContain("gap-1.5");
    expect(count(html, "data-mobile-day-seat")).toBe(1);
    expect(html).toContain("rounded-(--radius-panel)");
    expect(html).toContain("bg-(--content-fill)");
    expect(html).toContain("shadow-(--content-shadow)");
    expect(html).toContain("min-h-36");
  });

  test("announces loading instead of exposing decorative skeletons", () => {
    const html = renderMarkup(
      <CalendarMonthGridSkeleton
        days={Array.from({ length: 7 }, (_, i) => new Date(2026, 0, i + 1))}
      />,
    );

    expect(html).toContain("<output");
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('aria-hidden="true"');
  });
});
