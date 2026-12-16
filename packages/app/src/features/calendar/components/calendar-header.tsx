import type { JSX } from "react";
import { ChevronLeft, ChevronRight, RotateCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Segmented, type SegmentedOption } from "@/components/ui/segmented";
import { cn } from "cn";

import {
  CalendarCategoryFilter,
  type CalendarCategoryFilterValue,
  type ImpactFilterValue,
} from "./calendar-filters";

export type { CalendarCategoryFilterValue };

export type CalendarViewMode = "month" | "week";

const VIEW_OPTIONS: readonly SegmentedOption<CalendarViewMode>[] = [
  { value: "month", label: "Month" },
  { value: "week", label: "Week" },
];

export interface CalendarHeaderProps {
  category: CalendarCategoryFilterValue;
  onCategoryChange: (v: CalendarCategoryFilterValue) => void;
  impact: ImpactFilterValue;
  onImpactChange: (v: ImpactFilterValue) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onRefresh: () => void;
  isRefreshing?: boolean;
}

export function CalendarHeader({
  category,
  onCategoryChange,
  impact,
  onImpactChange,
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

      <CalendarCategoryFilter
        value={category}
        impact={impact}
        onChange={onCategoryChange}
        onImpactChange={onImpactChange}
      />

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
  impact: ImpactFilterValue;
  onImpactChange: (value: ImpactFilterValue) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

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
  impact,
  onImpactChange,
  onPrev,
  onNext,
  onToday,
  onRefresh,
  isRefreshing,
}: MobileCalendarHeaderProps): JSX.Element {
  return (
    <header
      data-mobile-calendar-header
      className="flex w-full min-w-0 shrink-0 flex-col gap-(--space-2) pb-(--space-2)"
    >
      <div className="flex min-w-0 items-center gap-(--space-1)">
        <Button variant="outline" size="icon" onClick={onPrev} aria-label="Previous period">
          <ChevronLeft />
        </Button>
        <h2 className="min-w-0 truncate px-(--space-1) text-(length:--text-title-lg) leading-(--line-height-title-lg) font-semibold tracking-(--tracking-title) text-foreground">
          {monthTitle}
        </h2>
        <Button variant="outline" size="icon" onClick={onNext} aria-label="Next period">
          <ChevronRight />
        </Button>
        <Button
          variant="outline"
          size="icon"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Refresh"
          className="ml-auto"
        >
          <RotateCw className={cn(isRefreshing && "animate-spin")} />
        </Button>
      </div>

      <div className="flex min-w-0 items-center justify-between gap-(--space-1)">
        <Button variant="outline" onClick={onToday}>
          Today
        </Button>

        <div className="flex min-w-0 items-center gap-(--space-1)">
          <CalendarCategoryFilter
            value={category}
            impact={impact}
            onChange={onCategoryChange}
            onImpactChange={onImpactChange}
          />
          <Segmented
            options={VIEW_OPTIONS}
            value={mode}
            onValueChange={onModeChange}
            aria-label="Calendar view"
          />
        </div>
      </div>
    </header>
  );
}
