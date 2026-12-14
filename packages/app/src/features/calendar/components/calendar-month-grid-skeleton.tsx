import type { JSX } from "react";

import { Surface } from "@/components/surface/surface";
import { Skeleton } from "@/components/ui/skeleton";

import { dayKey } from "../lib/date-utils";
import { MONTH_GRID_SURFACE_CLASS } from "./month-grid";

const CALENDAR_SKELETON_COLUMNS = 7;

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
        className="flex w-full flex-col gap-1.5"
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
        <div className="grid auto-rows-[2.625rem] grid-cols-7" aria-hidden="true">
          {days.map((date) => (
            <div key={dayKey(date)} data-calendar-skeleton-cell className="min-h-0 p-1">
              <Skeleton className="h-full min-h-0 rounded-control" />
            </div>
          ))}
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
          <Skeleton key={index} data-calendar-skeleton-head className="mx-1 h-4 rounded-control" />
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
