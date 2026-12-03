import type { JSX } from "react";
import type { UserFill } from "@0xsignal/shared";

import { EmptyState } from "@/components/empty-state";
import { TabsContent } from "@/components/ui/tabs";
import { TradeHistoryTable } from "@/features/trade/components/order-history-table";

interface WhaleCoinFillsTabProps {
  coinLabel: string;
  rows: UserFill[];
  isLoading: boolean;
  isError: boolean;
  isEmpty: boolean;
  complete: boolean;
  onRetry: () => void;
  observeFooter: (node: HTMLDivElement | null) => () => void;
}

export function WhaleCoinFillsTab({
  coinLabel,
  rows,
  isLoading,
  isError,
  isEmpty,
  complete,
  onRetry,
  observeFooter,
}: WhaleCoinFillsTabProps): JSX.Element {
  return (
    <TabsContent value="fills" className="flex min-h-0 flex-col">
      {isEmpty ? (
        <EmptyState title={`No fills for ${coinLabel}`} />
      ) : (
        <TradeHistoryTable
          fills={rows}
          isFillsLoading={isLoading}
          isFillsError={isError}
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
