import type { JSX } from "react";

import { Tabs, TabsList } from "@/components/ui/tabs";
import { TabTrigger } from "@/features/trade/components/shared-table-components";

import { useWhaleHistoryWindow } from "../hooks/use-whale-history-window";
import { canonicalCoin } from "../lib/coin-identity";
import type { EntrySide } from "../lib/entry-proof";
import { WhaleCoinFillsTab } from "./whale-coin-fills-tab";
import { WhaleCoinOrdersTab } from "./whale-coin-orders-tab";

interface WhaleCoinHistoryProps {
  coin: string;
  readOnlyAddress: string | undefined;
  currentSide?: EntrySide | null;
}

export function WhaleCoinHistory({
  coin,
  readOnlyAddress,
  currentSide = null,
}: WhaleCoinHistoryProps): JSX.Element {
  const coinLabel = canonicalCoin(coin);
  const history = useWhaleHistoryWindow({ coin, readOnlyAddress, currentSide });

  return (
    <Tabs defaultValue="orders" className="flex min-h-0 flex-1 flex-col gap-inline">
      <TabsList variant="line" className="flex shrink-0 gap-1">
        <TabTrigger value="orders" count={history.orders.length}>
          Orders
        </TabTrigger>
        <TabTrigger value="fills" count={history.fills.length}>
          Fills
        </TabTrigger>
      </TabsList>

      <WhaleCoinOrdersTab
        coinLabel={coinLabel}
        currentSide={currentSide}
        focusCurrentSide={history.focusCurrentSide}
        onFocusCurrentSideChange={history.setFocusCurrentSide}
        rows={history.visibleOrders}
        isLoading={history.ordersLoading}
        isError={history.ordersError}
        isEmpty={history.ordersEmpty}
        complete={history.ordersComplete}
        onRetry={history.refetchOrders}
        observeFooter={history.observeOrdersFooter}
      />

      <WhaleCoinFillsTab
        coinLabel={coinLabel}
        rows={history.visibleFills}
        isLoading={history.fillsLoading}
        isError={history.fillsError}
        isEmpty={history.fillsEmpty}
        complete={history.fillsComplete}
        onRetry={history.refetchFills}
        observeFooter={history.observeFillsFooter}
      />
    </Tabs>
  );
}
