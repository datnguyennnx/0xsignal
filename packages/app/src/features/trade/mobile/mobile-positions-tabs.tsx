import { TabsList, TabsTrigger } from "@/components/ui/tabs";

import type { PositionTabCounts } from "../hooks/use-position-management-data";

export type MobilePositionTabValue =
  | "balances"
  | "positions"
  | "open-orders"
  | "twap"
  | "trade-history"
  | "funding-history"
  | "order-history";

export type MobileAccountEntry = "open-orders" | "assets" | "info" | "history";

export type MobileAccountGate = "connect" | "sign-in";

interface MobilePositionTabDefinition {
  value: MobilePositionTabValue;
  label: string;
  countKey?: keyof PositionTabCounts;
}

const MOBILE_POSITION_TABS: readonly MobilePositionTabDefinition[] = [
  { value: "balances", label: "Balances", countKey: "balances" },
  { value: "positions", label: "Positions", countKey: "positions" },
  { value: "open-orders", label: "Open Orders", countKey: "openOrders" },
  { value: "twap", label: "TWAP" },
  { value: "trade-history", label: "Trade History" },
  { value: "funding-history", label: "Funding History" },
  { value: "order-history", label: "Order History" },
];

export function MobilePositionsTabs({ counts }: { counts?: PositionTabCounts | undefined }) {
  return (
    <div
      data-mobile-tab-strip=""
      className="scrollbar-none w-full shrink-0 overflow-x-auto overscroll-x-contain"
    >
      <TabsList
        aria-label="Account views"
        variant="line"
        className="w-max min-w-full justify-start gap-1"
      >
        {MOBILE_POSITION_TABS.map((tab) => {
          const count = tab.countKey === undefined ? undefined : counts?.[tab.countKey];

          return (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              variant="text"
              className="hit-area relative [--control-px:0.625rem]"
            >
              {tab.label}
              {count !== undefined && (
                <span className="type-data font-normal tabular-nums text-muted-foreground">
                  ({count})
                </span>
              )}
            </TabsTrigger>
          );
        })}
      </TabsList>
    </div>
  );
}
