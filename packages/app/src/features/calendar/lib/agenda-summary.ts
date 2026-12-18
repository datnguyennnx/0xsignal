import type { EconomicEvent } from "@0xsignal/shared";

/** Display order for impact tallies, shared by visible and spoken summaries. */
export const IMPACT_ORDER = ["high", "medium", "low"] as const;

export interface AgendaSummary {
  count: number;
  countLabel: string;
  impacts: { high: number; medium: number; low: number };
  impactLabel: string;
  label: string;
}

function eventCountLabel(count: number): string {
  if (count === 0) return "No events";
  return count === 1 ? "1 event" : `${count} events`;
}

/**
 * Heading text for exactly the events the agenda lists, so the header and the
 * rows below it can never disagree about the count.
 */
export function summariseAgenda(events: readonly Pick<EconomicEvent, "impact">[]): AgendaSummary {
  const impacts = { high: 0, medium: 0, low: 0 };
  for (const event of events) {
    impacts[event.impact] += 1;
  }

  const impactLabel = IMPACT_ORDER.filter((impact) => impacts[impact] > 0)
    .map((impact) => `${impacts[impact]} ${impact}`)
    .join(" · ");
  const countLabel = eventCountLabel(events.length);

  return {
    count: events.length,
    countLabel,
    impacts,
    impactLabel,
    label: impactLabel === "" ? countLabel : `${countLabel} · ${impactLabel}`,
  };
}
