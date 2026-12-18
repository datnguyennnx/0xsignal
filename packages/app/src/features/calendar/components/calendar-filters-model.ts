import type { CalendarCategory, CalendarImpact } from "@0xsignal/shared";

import type { CalendarQueryFilters } from "../lib/date-utils";

export type CalendarCategoryFilterValue = "all" | CalendarCategory;

export type ImpactFilterValue = "all" | CalendarImpact;

export const CATEGORY_LABEL: Record<CalendarCategoryFilterValue, string> = {
  all: "All",
  macro: "Macro",
  fx: "FX",
  crypto: "Crypto",
};

/** The map is the owner: options and the type guard are derived from it. */
export function isCategoryFilterValue(value: string): value is CalendarCategoryFilterValue {
  return Object.hasOwn(CATEGORY_LABEL, value);
}

export const CATEGORY_OPTIONS = Object.keys(CATEGORY_LABEL).filter((key) =>
  isCategoryFilterValue(key),
);

export function categoryLabel(value: CalendarCategoryFilterValue): string {
  return CATEGORY_LABEL[value];
}

export const IMPACT_LABEL: Record<CalendarImpact, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export const IMPACT_OPTIONS = [
  { value: "all", label: "All impacts" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
] as const satisfies readonly { value: ImpactFilterValue; label: string }[];

export function isImpactFilterValue(value: string): value is ImpactFilterValue {
  return value === "all" || Object.hasOwn(IMPACT_LABEL, value);
}

export function toQueryFilters(
  category: CalendarCategoryFilterValue,
  impact: ImpactFilterValue,
): CalendarQueryFilters {
  return {
    ...(category === "all" ? {} : { category }),
    ...(impact === "all" ? {} : { impact }),
  };
}

export function categoryEmptyReason(
  category: CalendarCategoryFilterValue,
): "first-use" | "no-results" {
  return category === "all" ? "first-use" : "no-results";
}

export interface CalendarMonthEmptyCopy {
  readonly title: string;
  readonly description: string;
  readonly canClearCategory: boolean;
}

export function calendarMonthEmptyCopy(
  category: CalendarCategoryFilterValue,
  monthTitle: string,
): CalendarMonthEmptyCopy {
  if (category === "all") {
    return {
      title: `No events in ${monthTitle}`,
      description: "Nothing is scheduled for this month.",
      canClearCategory: false,
    };
  }

  const label = categoryLabel(category);
  return {
    title: `No ${label} events this month`,
    description: `The ${label} filter is hiding other events. Clear it to see everything scheduled in ${monthTitle}.`,
    canClearCategory: true,
  };
}
