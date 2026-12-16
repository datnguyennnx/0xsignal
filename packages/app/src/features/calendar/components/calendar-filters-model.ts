import type { CalendarCategory, CalendarImpact } from "@0xsignal/shared";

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
