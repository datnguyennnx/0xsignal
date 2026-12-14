import type { JSX } from "react";
import { ChevronLeft, ChevronRight, RotateCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Segmented, type SegmentedOption } from "@/components/ui/segmented";
import { cn } from "cn";

import { CalendarCategoryFilter, type CalendarCategoryFilterValue } from "./calendar-filters";

export type { CalendarCategoryFilterValue };

export type CalendarViewMode = "month" | "week";

const VIEW_OPTIONS: readonly SegmentedOption<CalendarViewMode>[] = [
  { value: "month", label: "Month" },
  { value: "week", label: "Week" },
];

export interface CalendarHeaderProps {
  category: CalendarCategoryFilterValue;
  onCategoryChange: (v: CalendarCategoryFilterValue) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onRefresh: () => void;
  isRefreshing?: boolean;
}

export function CalendarHeader({
  category,
  onCategoryChange,
  onPrev,
  onNext,
  onToday,
  onRefresh,
  isRefreshing = false,
}: CalendarHeaderProps): JSX.Element {
  return (
    <div className="row-actions w-full min-w-0 shrink-0 justify-between md:w-auto md:justify-start">
      <Button variant="outline" size="icon" onClick={onPrev} aria-label="Previous period">
        <ChevronLeft />
      </Button>
      <Button variant="outline" size="icon" onClick={onNext} aria-label="Next period">
        <ChevronRight />
      </Button>

      <Button variant="outline" onClick={onToday}>
        Today
      </Button>

      <CalendarCategoryFilter value={category} onChange={onCategoryChange} />

      <Button
        variant="outline"
        size="icon"
        onClick={onRefresh}
        disabled={isRefreshing}
        aria-label="Refresh"
      >
        <RotateCw className={cn(isRefreshing && "animate-spin")} />
      </Button>
    </div>
  );
}

export interface MobileCalendarHeaderProps {
  monthTitle: string;
  mode: CalendarViewMode;
  onModeChange: (mode: CalendarViewMode) => void;
  category: CalendarCategoryFilterValue;
  onCategoryChange: (value: CalendarCategoryFilterValue) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

/** Plain text/icon controls: the header stays on the page canvas instead of drawing boxes. */
const MOBILE_ICON_BUTTON_CLASS =
  "flex size-10 shrink-0 items-center justify-center rounded-control text-foreground motion-control press hover:bg-(--control-hover-bg) focus-ring disabled:opacity-40";

const MOBILE_TEXT_BUTTON_CLASS =
  "flex h-10 shrink-0 items-center rounded-control px-3 type-control font-medium text-foreground motion-control press hover:bg-(--control-hover-bg) focus-ring";

/**
 * Two fixed rows so the five controls never wrap at 320px: month paging above the
 * thumb controls. Month/Week is a local presentation mode, not shared board state.
 */
export function MobileCalendarHeader({
  monthTitle,
  mode,
  onModeChange,
  category,
  onCategoryChange,
  onPrev,
  onNext,
  onToday,
  onRefresh,
  isRefreshing,
}: MobileCalendarHeaderProps): JSX.Element {
  return (
    <header
      data-mobile-calendar-header
      className="flex w-full min-w-0 shrink-0 flex-col gap-2 pb-2"
    >
      <div className="flex min-w-0 items-center gap-1">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous period"
          className={MOBILE_ICON_BUTTON_CLASS}
        >
          <ChevronLeft className="size-5" />
        </button>
        <h2 className="whitespace-nowrap px-1 text-[0.9375rem] leading-none font-semibold tracking-(--tracking-title) text-foreground">
          {monthTitle}
        </h2>
        <button
          type="button"
          onClick={onNext}
          aria-label="Next period"
          className={MOBILE_ICON_BUTTON_CLASS}
        >
          <ChevronRight className="size-5" />
        </button>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Refresh"
          className={cn(MOBILE_ICON_BUTTON_CLASS, "ml-auto")}
        >
          <RotateCw className={cn("size-4", isRefreshing && "animate-spin")} />
        </button>
      </div>

      <div className="flex min-w-0 items-center justify-between gap-2">
        <button type="button" onClick={onToday} className={MOBILE_TEXT_BUTTON_CLASS}>
          Today
        </button>

        <div className="flex min-w-0 items-center gap-2">
          <div className="flex min-w-0 [&_button]:h-10 [&_button]:gap-1 [&_button]:rounded-control [&_button]:bg-none [&_button]:bg-transparent [&_button]:px-2 [&_button]:text-foreground [&_button]:shadow-none [&_button]:ring-0">
            <CalendarCategoryFilter value={category} onChange={onCategoryChange} />
          </div>
          <Segmented
            options={VIEW_OPTIONS}
            value={mode}
            onValueChange={onModeChange}
            aria-label="Calendar view"
            className="h-10! [&_[data-segmented-value]]:px-2.5"
          />
        </div>
      </div>
    </header>
  );
}
