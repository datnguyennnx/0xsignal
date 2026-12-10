import type { JSX } from "react";
import { ChevronLeft, ChevronRight, RotateCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "cn";

import { CalendarCategoryFilter, type CalendarCategoryFilterValue } from "./calendar-filters";

export type { CalendarCategoryFilterValue };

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
