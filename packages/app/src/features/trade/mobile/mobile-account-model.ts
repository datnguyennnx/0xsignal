import type {
  MobileAccountEntry,
  MobileAccountGate,
  MobilePositionTabValue,
} from "./mobile-positions-tabs";

export const MOBILE_ACCOUNT_ENTRY_VIEW: Record<MobileAccountEntry, MobilePositionTabValue> = {
  "open-orders": "open-orders",
  assets: "positions",
  info: "balances",
  history: "trade-history",
};

export function isMobilePositionTab(value: unknown): value is MobilePositionTabValue {
  return (
    value === "balances" ||
    value === "positions" ||
    value === "open-orders" ||
    value === "twap" ||
    value === "trade-history" ||
    value === "funding-history" ||
    value === "order-history"
  );
}

export function resolveMobileAccountGate(
  readOnlyAddress: string | undefined,
  ownAddress: string | undefined,
  isAuthenticated: boolean,
): MobileAccountGate | null {
  if (readOnlyAddress !== undefined) return null;
  if (ownAddress === undefined) return "connect";
  if (!isAuthenticated) return "sign-in";
  return null;
}
