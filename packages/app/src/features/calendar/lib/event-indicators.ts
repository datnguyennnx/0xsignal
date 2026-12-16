import type { CalendarImpact, EconomicEvent } from "@0xsignal/shared";

export const MAX_EVENT_DOTS = 3;

export interface EventIndicators {
  dots: number;
  overflow: number;
  label: string;
}

const IMPACT_RANK: Record<CalendarImpact, number> = {
  low: 0,
  medium: 1,
  high: 2,
};

const IMPACT_TONE_CLASS: Record<CalendarImpact, string> = {
  high: "text-destructive",
  medium: "text-info",
  low: "text-muted-foreground",
};

function eventCountLabel(count: number): string {
  if (count === 0) return "No events";
  return count === 1 ? "1 event" : `${count} events`;
}

export function eventIndicators(count: number): EventIndicators {
  const total = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const dots = Math.min(total, MAX_EVENT_DOTS);
  return { dots, overflow: total - dots, label: eventCountLabel(total) };
}

export function eventDotTone(events: readonly Pick<EconomicEvent, "impact">[]): string {
  let tone: CalendarImpact = "low";
  for (const event of events) {
    if (IMPACT_RANK[event.impact] > IMPACT_RANK[tone]) tone = event.impact;
  }
  return IMPACT_TONE_CLASS[tone];
}
