import type { CalendarCategory, CalendarImpact, EconomicEvent } from "@0xsignal/shared";
import type { JSX } from "react";

import { Banknote, Bitcoin, ChevronRight, Landmark, type LucideIcon } from "lucide-react";

import { cn } from "cn";

import { categoryLabel } from "../components/calendar-filters-model";
import { formatEventTime } from "../lib/date-utils";

const CATEGORY_ICON: Record<CalendarCategory, LucideIcon> = {
  macro: Landmark,
  fx: Banknote,
  crypto: Bitcoin,
};

const CATEGORY_ICON_CLASS: Record<CalendarCategory, string> = {
  macro: "text-(--data-series-1)",
  fx: "text-(--data-series-2)",
  crypto: "text-(--data-series-3)",
};

const IMPACT_LABEL: Record<CalendarImpact, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

const IMPACT_DOT_CLASS: Record<CalendarImpact, string> = {
  low: "text-muted-foreground",
  medium: "text-info",
  high: "text-destructive",
};

interface MobileEventCardProps {
  event: EconomicEvent;
  onSelect: (event: EconomicEvent) => void;
}

/** A flat agenda row: time, category icon and the whole title. */
export function MobileEventCard({ event, onSelect }: MobileEventCardProps): JSX.Element {
  const CategoryIcon = CATEGORY_ICON[event.category];

  return (
    <button
      type="button"
      data-mobile-event-card
      onClick={() => {
        onSelect(event);
      }}
      className="flex min-h-10 w-full min-w-0 items-center gap-3 px-3 py-2.5 text-left motion-control press active:bg-(--control-active-bg) focus-inset"
    >
      <time
        dateTime={event.scheduledAt}
        className="w-10 shrink-0 whitespace-nowrap text-(length:--text-data) leading-(--line-height-data) font-medium tabular-nums text-muted-foreground"
      >
        {formatEventTime(event.scheduledAt, event.allDay)}
      </time>

      <span
        aria-hidden="true"
        className={cn(
          "flex size-5 shrink-0 items-center justify-center rounded-full bg-(--well-fill)",
          CATEGORY_ICON_CLASS[event.category],
        )}
      >
        <CategoryIcon strokeWidth={1.5} className="size-3" />
      </span>

      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="break-words text-(length:--sheet-title) leading-(--line-height-title) font-medium text-foreground">
          {event.title}
        </span>
        <span
          data-event-meta
          className="flex min-w-0 flex-wrap items-center gap-1.5 text-(length:--text-data) leading-(--line-height-data) text-muted-foreground"
        >
          <span>{categoryLabel(event.category)}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex min-w-0 items-center gap-1">
            <span
              aria-hidden="true"
              className={cn(
                "size-1 shrink-0 rounded-full bg-current",
                IMPACT_DOT_CLASS[event.impact],
              )}
            />
            <span>{IMPACT_LABEL[event.impact]} impact</span>
          </span>
        </span>
      </span>

      <ChevronRight aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
    </button>
  );
}
