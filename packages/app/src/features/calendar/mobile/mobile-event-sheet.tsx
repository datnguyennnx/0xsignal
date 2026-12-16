import type { CalendarImpact, EconomicEvent } from "@0xsignal/shared";
import type { JSX, ReactNode } from "react";

import { format } from "date-fns";
import { ExternalLink } from "lucide-react";

import { cn } from "cn";
import { MobileSheet } from "@/components/ui/sheet";

import { categoryLabel } from "../components/calendar-filters-model";
import { formatEventTime } from "../lib/date-utils";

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

interface DetailRowProps {
  label: string;
  children: ReactNode;
}

function DetailRow({ label, children }: DetailRowProps): JSX.Element {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="shrink-0 type-label text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right type-data font-medium text-foreground">{children}</dd>
    </div>
  );
}

interface MobileEventSheetProps {
  event: EconomicEvent | null;
  onClose: () => void;
}

/** Full event detail on one clean sheet; the row that opened it stays the only trigger. */
export function MobileEventSheet({ event, onClose }: MobileEventSheetProps): JSX.Element {
  const hasSource = event !== null && event.sourceUrl !== null && event.sourceUrl !== "";

  return (
    <MobileSheet
      open={event !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={event?.title ?? "Event"}
      detent="medium"
    >
      {event !== null && (
        <div data-mobile-event-sheet className="flex min-w-0 flex-col gap-3 pb-2">
          <dl className="flex flex-col">
            <DetailRow label="Date">
              {format(new Date(event.scheduledAt), "EEEE, MMM d, yyyy")}
            </DetailRow>
            <DetailRow label="Time">{formatEventTime(event.scheduledAt, event.allDay)}</DetailRow>
            <DetailRow label="Category">{categoryLabel(event.category)}</DetailRow>
            <DetailRow label="Impact">
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-1 shrink-0 rounded-full bg-current",
                    IMPACT_DOT_CLASS[event.impact],
                  )}
                />
                {IMPACT_LABEL[event.impact]} impact
              </span>
            </DetailRow>
            <DetailRow label="Country">
              {[event.country, event.currency].filter((value) => value !== null).join(" · ")}
            </DetailRow>
            {event.period !== null && <DetailRow label="Period">{event.period}</DetailRow>}
            {event.actual !== null && <DetailRow label="Actual">{event.actual}</DetailRow>}
            {event.forecast !== null && <DetailRow label="Forecast">{event.forecast}</DetailRow>}
            {event.previous !== null && <DetailRow label="Previous">{event.previous}</DetailRow>}
            {event.revised !== null && <DetailRow label="Revised">{event.revised}</DetailRow>}
          </dl>

          {hasSource && (
            <a
              href={event.sourceUrl ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-(--hit-min) items-center gap-1 type-control font-medium text-info focus-ring"
            >
              Open source
              <ExternalLink aria-hidden="true" className="size-icon-sm" />
            </a>
          )}

          <p className="type-label text-muted-foreground">{event.attribution}</p>
        </div>
      )}
    </MobileSheet>
  );
}
