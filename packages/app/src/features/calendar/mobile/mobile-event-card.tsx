import type { CalendarCategory, CalendarImpact, EconomicEvent } from "@0xsignal/shared";
import type { JSX } from "react";

import { Banknote, Bitcoin, Landmark, type LucideIcon } from "lucide-react";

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

const IMPACT_CLASS: Record<CalendarImpact, string> = {
  low: "text-muted-foreground",
  medium: "text-info",
  high: "text-destructive",
};

interface MobileEventCardProps {
  event: EconomicEvent;
  onSelect: (event: EconomicEvent) => void;
}

/** A flat agenda row: time, category icon and the whole title, with one hairline below. */
export function MobileEventCard({ event, onSelect }: MobileEventCardProps): JSX.Element {
  const CategoryIcon = CATEGORY_ICON[event.category];

  return (
    <button
      type="button"
      data-mobile-event-card
      onClick={() => {
        onSelect(event);
      }}
      className="flex min-h-[3.25rem] w-full min-w-0 items-start gap-3 border-b border-(--border-subtle) px-3 py-3 text-left motion-control press focus-inset"
    >
      <time
        dateTime={event.scheduledAt}
        className="w-[3.75rem] shrink-0 whitespace-nowrap text-[0.6875rem] leading-5 font-medium tabular-nums text-secondary-foreground/80"
      >
        {formatEventTime(event.scheduledAt, event.allDay)}
      </time>

      <span className={cn("mt-1 shrink-0", CATEGORY_ICON_CLASS[event.category])}>
        <CategoryIcon aria-hidden="true" strokeWidth={1.5} className="size-3.5" />
      </span>

      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="break-words text-[0.8125rem] leading-snug font-medium text-foreground">
          {event.title}
        </span>
        <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-[0.6875rem] leading-4 text-muted-foreground">
          <span>{categoryLabel(event.category)}</span>
          <span aria-hidden="true">·</span>
          <span className={cn("shrink-0", IMPACT_CLASS[event.impact])}>
            {IMPACT_LABEL[event.impact]} impact
          </span>
        </span>
      </span>
    </button>
  );
}
