import { Fragment, type JSX } from "react";
import type { EconomicEvent } from "@0xsignal/shared";

import { isSameDay } from "date-fns";

import { Region } from "@/components/region";
import { usePanelHeader } from "@/components/side-panel";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { AsyncState } from "@/lib/async-state";

import { useNow } from "../hooks/use-now";
import { formatClockTime, formatDayHeading } from "../lib/date-utils";

import { EventRow } from "./event-row";

export interface DayDetailPanelProps {
  date: Date;
  state: AsyncState<EconomicEvent[]>;
  onRetry?: () => void;
}

const SKELETON_KEYS = ["event-1", "event-2", "event-3", "event-4"];

interface EmptyCopy {
  title: string;
  description: string;
}

function emptyCopyFor(reason: "first-use" | "no-results"): EmptyCopy {
  if (reason === "first-use") {
    return {
      title: "No events scheduled",
      description: "Nothing is scheduled for this day yet.",
    };
  }
  return {
    title: "No events scheduled",
    description: "This day has no events. Pick another day.",
  };
}

function NowBar({ now }: { now: Date }): JSX.Element {
  return (
    <Badge
      variant="secondary"
      className="self-start bg-muted font-normal text-muted-foreground tabular-nums"
    >
      now {formatClockTime(now)}
    </Badge>
  );
}

interface DayHeaderProps {
  heading: string;
  countLabel: string | undefined;
}

function DayHeader({ heading, countLabel }: DayHeaderProps): JSX.Element {
  return (
    <div className="flex items-center gap-inline">
      <h2 className="flex min-w-0 flex-1 items-center gap-inline type-title font-semibold tracking-(--tracking-title) text-foreground">
        <span className="truncate">{heading}</span>
        {countLabel !== undefined && (
          <Badge
            variant="secondary"
            className="bg-muted font-normal text-muted-foreground tabular-nums"
          >
            {countLabel}
          </Badge>
        )}
      </h2>
    </div>
  );
}

export function DayDetailPanel({ date, state, onRetry }: DayDetailPanelProps): JSX.Element {
  const heading = formatDayHeading(date);
  const now = useNow();
  const showNowBar = isSameDay(date, now);
  const empty = emptyCopyFor(state.status === "empty" ? state.reason : "no-results");
  const count = state.status === "ready" ? state.data.length : null;
  const countLabel = count === null ? undefined : `${count} ${count === 1 ? "event" : "events"}`;
  const hasShellHeader = usePanelHeader(heading, countLabel);

  return (
    <div className="flex h-full flex-col gap-stack">
      {!hasShellHeader && <DayHeader heading={heading} countLabel={countLabel} />}

      <Region
        state={state}
        label="Day events"
        className="flex flex-col gap-stack"
        skeleton={
          <div className="flex flex-col gap-inline">
            {SKELETON_KEYS.map((key) => (
              <div
                key={key}
                className="flex h-10 items-center rounded-(--r-inner) p-2 [--r-inner:var(--radius-control)] bg-(--content-fill)"
              >
                <Skeleton className="h-[1.35em] w-2/3 type-data" />
              </div>
            ))}
          </div>
        }
        empty={empty}
        error={
          onRetry === undefined
            ? { title: "Unable to load events" }
            : { title: "Unable to load events", retry: onRetry }
        }
      >
        {(events) => {
          const sorted = events.toSorted((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
          const nowBarIndex = showNowBar
            ? sorted.findIndex((event) => event.scheduledAt > now.toISOString())
            : -1;

          return (
            <div className="flex flex-col gap-stack">
              <TooltipProvider>
                <div className="flex flex-col gap-inline">
                  {sorted.map((event, index) => (
                    <Fragment key={event.id}>
                      {index === nowBarIndex && <NowBar now={now} />}
                      <EventRow event={event} />
                    </Fragment>
                  ))}
                </div>
              </TooltipProvider>
              {showNowBar && nowBarIndex === -1 && <NowBar now={now} />}
            </div>
          );
        }}
      </Region>
    </div>
  );
}
