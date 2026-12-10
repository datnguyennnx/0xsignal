import { formatPrice } from "@/core/utils/formatters";

import type { SheetFormValues } from "./rule-build";

export const RULE_LIMIT = 10;

export function initialSheetValues(
  defaultSymbol: string | undefined,
  defaultPrice: number | undefined,
): SheetFormValues {
  return {
    symbol: defaultSymbol?.toUpperCase() ?? "",
    operator: "above",
    value: defaultPrice === undefined ? "" : String(defaultPrice),
    repeat: "once",
    expiry: "never",
    forSeconds: "0",
  };
}

export interface SheetDerivedState {
  numericValue: number;
  hasPrice: boolean;
  canArm: boolean;
  quickLimitReached: boolean;
  quickTitle: string;
}

export function deriveSheet(
  values: SheetFormValues,
  isQuick: boolean,
  ruleCount: number,
): SheetDerivedState {
  const normalizedSymbol = values.symbol.trim().toUpperCase();
  const numericValue = Number(values.value);
  const hasPrice = values.value.trim() !== "" && Number.isFinite(numericValue) && numericValue > 0;
  const canArm = normalizedSymbol !== "" && hasPrice;
  return {
    numericValue,
    hasPrice,
    canArm,
    quickLimitReached: isQuick && ruleCount >= RULE_LIMIT,
    quickTitle: hasPrice ? `Alert at ${formatPrice(numericValue)}` : "New alert",
  };
}
