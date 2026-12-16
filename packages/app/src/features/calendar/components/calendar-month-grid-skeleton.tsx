import type { JSX } from "react";

import { Surface } from "@/components/surface/surface";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";

import { dayKey } from "../lib/date-utils";
import { MONTH_GRID_SURFACE_CLASS } from "./month-grid";

const CALENDAR_SKELETON_COLUMNS = 7;
const CALENDAR_SKELETON_AGENDA_ROWS = 2;

/** Reserves the real month grid's shape: weekday header plus one cell per grid day. */
export function CalendarMonthGridSkeleton({
  days,
  compact = false,
}: {
  days: readonly Date[];
  compact?: boolean;
}): JSX.Element {
  if (compact) {
    return (
      <output
        aria-live="polite"
        aria-busy="true"
        aria-label="Loading calendar events"
        className="flex w-full flex-col gap-(--space-2)"
      >
        <div className="grid h-5 grid-cols-7 items-center" aria-hidden="true">
          {Array.from({ length: CALENDAR_SKELETON_COLUMNS }, (_, index) => (
            <Skeleton
              key={index}
              data-calendar-skeleton-head
              className="mx-1 h-2.5 rounded-control"
            />
          ))}
        </div>
        <div className="grid auto-rows-8 grid-cols-7" aria-hidden="true">
          {days.map((date) => (
            <div key={dayKey(date)} data-calendar-skeleton-cell className="min-h-0 p-1">
              <Skeleton className="h-full min-h-0 rounded-control" />
            </div>
          ))}
        </div>
        <div className="flex w-full flex-col pt-3" aria-hidden="true">
          <div
            data-mobile-day-seat=""
            className="flex min-h-36 w-full flex-col overflow-hidden rounded-(--radius-panel) bg-(--content-fill) shadow-(--content-shadow)"
          >
            <div className="flex items-center justify-between gap-3 px-3 pt-3 pb-2">
              <Skeleton
                surface="flat"
                className="h-[1lh] w-32 text-[length:var(--sheet-title)] leading-(--line-height-title)"
              />
              <Skeleton
                surface="flat"
                className="h-[1lh] w-16 text-[length:var(--text-body)] leading-(--line-height-body)"
              />
            </div>
            <div className="flex flex-col gap-1 px-3 pb-3">
              {Array.from({ length: CALENDAR_SKELETON_AGENDA_ROWS }, (_, index) => (
                <Skeleton key={index} surface="flat" className="h-10 w-full rounded-control" />
              ))}
            </div>
          </div>
        </div>
      </output>
    );
  }

  return (
    <Surface
      as="output"
      surfaceRole="pane"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading calendar events"
      className={MONTH_GRID_SURFACE_CLASS}
    >
      <div className="grid grid-cols-7 gap-1 md:gap-3" aria-hidden="true">
        {Array.from({ length: CALENDAR_SKELETON_COLUMNS }, (_, index) => (
          <div key={index} className="px-1 py-1">
            <SkeletonText data-calendar-skeleton-head className="block type-label" />
          </div>
        ))}
      </div>
      <div
        className="grid min-h-0 flex-1 auto-rows-fr grid-cols-7 gap-1 md:gap-3"
        aria-hidden="true"
      >
        {days.map((date) => (
          <div key={dayKey(date)} data-calendar-skeleton-cell className="min-h-0 p-1 md:p-3">
            <Skeleton className="h-full min-h-0 rounded-control" />
          </div>
        ))}
      </div>
    </Surface>
  );
}
