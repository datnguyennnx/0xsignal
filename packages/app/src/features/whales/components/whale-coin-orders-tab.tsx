import type { JSX } from "react";
import type { HistoricalOrderEntry } from "@0xsignal/shared";

import { EmptyState } from "@/components/empty-state";
import { TabsContent } from "@/components/ui/tabs";
import { Toggle } from "@/components/ui/toggle";
import { HistoryOrderTable } from "@/features/trade/components/order-history-table";

import type { EntrySide } from "../lib/entry-proof";

interface WhaleCoinOrdersTabProps {
  coinLabel: string;
  currentSide: EntrySide | null;
  focusCurrentSide: boolean;
  onFocusCurrentSideChange: (focus: boolean) => void;
  rows: HistoricalOrderEntry[];
  isLoading: boolean;
  isError: boolean;
  isEmpty: boolean;
  complete: boolean;
  onRetry: () => void;
  observeFooter: (node: HTMLDivElement | null) => () => void;
}

function sideName(side: EntrySide): string {
  return side === "long" ? "Long" : "Short";
}

export function WhaleCoinOrdersTab({
  coinLabel,
  currentSide,
  focusCurrentSide,
  onFocusCurrentSideChange,
  rows,
  isLoading,
  isError,
  isEmpty,
  complete,
  onRetry,
  observeFooter,
}: WhaleCoinOrdersTabProps): JSX.Element {
  const sideLabel = currentSide === null ? null : sideName(currentSide);
  const focused = sideLabel !== null && focusCurrentSide;

  return (
    <TabsContent value="orders" className="flex min-h-0 flex-col gap-inline">
      {sideLabel === null ? null : (
        <div className="flex shrink-0 items-center justify-between gap-inline">
          <p className="min-w-0 type-data text-muted-foreground">
            {focused ? `Orders building the current ${sideLabel} position` : "Showing all orders"}
          </p>
          <Toggle
            pressed={!focusCurrentSide}
            onPressedChange={(pressed) => {
              onFocusCurrentSideChange(!pressed);
            }}
            className="shrink-0"
          >
            All orders
          </Toggle>
        </div>
      )}
      {isEmpty ? (
        <EmptyState
          title={focused ? `No ${sideLabel} orders for ${coinLabel}` : `No orders for ${coinLabel}`}
        />
      ) : (
        <HistoryOrderTable
          histOrders={rows}
          isHistLoading={isLoading}
          isHistError={isError}
          onRetry={onRetry}
          footer={
            complete || isLoading ? undefined : (
              <div ref={observeFooter} aria-hidden="true" className="h-px w-full" />
            )
          }
        />
      )}
    </TabsContent>
  );
}
