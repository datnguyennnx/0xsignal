import type { EconomicEvent } from "@0xsignal/shared";
import type { JSX } from "react";

import { ExternalLink } from "lucide-react";

import { cn } from "cn";
import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

import { formatEventTime } from "../lib/date-utils";

interface EventRowProps {
  event: EconomicEvent;
  className?: string;
}

export function EventRow({ event, className }: EventRowProps): JSX.Element {
  const hasSource = event.sourceUrl !== null && event.sourceUrl !== "";

  const content = (
    <div className="flex min-w-0 items-baseline gap-2">
      <span className="shrink-0 type-data text-secondary-foreground/80 tabular-nums">
        {formatEventTime(event.scheduledAt, event.allDay)}
      </span>
      <span className="min-w-0 flex-1 truncate type-data font-medium text-foreground">
        {event.title}
      </span>
      {hasSource && (
        <ExternalLink
          className="size-icon-sm shrink-0 self-center text-muted-foreground opacity-0 motion-fade group-hover:opacity-100"
          aria-hidden="true"
        />
      )}
    </div>
  );

  const cardClass = cn(
    "group [--r-inner:var(--radius-control)] [--surface-fill:var(--content-fill)] rounded-(--r-inner) p-2 motion-control focus-ring",
    hasSource && "cursor-pointer",
    className,
  );

  return hasSource ? (
    <Tooltip>
      <TooltipTrigger
        render={
          <a
            {...surfaceAttrs({ role: "control" })}
            href={event.sourceUrl ?? undefined}
            target="_blank"
            rel="noopener noreferrer"
            className={cardClass}
          >
            {content}
          </a>
        }
      />
      <TooltipContent>{event.attribution}</TooltipContent>
    </Tooltip>
  ) : (
    <div {...surfaceAttrs({ role: "control" })} className={cardClass}>
      {content}
    </div>
  );
}
