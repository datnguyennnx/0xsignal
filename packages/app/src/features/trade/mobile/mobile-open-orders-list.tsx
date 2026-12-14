import type { ReactNode } from "react";
import type { OpenOrder } from "@0xsignal/shared";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Surface } from "@/components/surface/surface";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatSize } from "@/core/utils/formatters";

import { FieldRow, resolveRowStatus } from "../components/shared-table-components";
import { formatOrderValue, getOrderType, getTriggerLabel } from "../utils/trigger-utils";
import { formatTime } from "../utils/shared-table-utils";

import { AccountSectionHeader } from "./account-parts";
import {
  OPEN_ORDER_GRID_CLASS,
  OPEN_ORDER_NUMERIC_CELL_CLASS,
  deriveOpenOrderAmounts,
  openOrderSideClass,
  openOrderSideLabel,
  tpSlRole,
} from "./open-order-rows";

const PANEL_CLASS = "flex w-full min-w-0 flex-col gap-1 p-(--panel-pad)";
const LIST_CLASS = "flex w-full min-w-0 flex-col divide-y divide-border/30";
const CARD_CLASS = "flex flex-col gap-1.5 py-2 first:pt-0 last:pb-0";
const VALUE_CLASS = "type-data tabular-nums font-medium";

export function OpenOrderColumnHeader() {
  return (
    <div className={`${OPEN_ORDER_GRID_CLASS} type-label text-muted-foreground`}>
      <span>Asset</span>
      <span>Side</span>
      <span className="text-right">Size</span>
      <span className="text-right">Price</span>
    </div>
  );
}

export function OpenOrderSideCell({ side }: { side: OpenOrder["side"] }) {
  return <span className={openOrderSideClass(side)}>{openOrderSideLabel(side)}</span>;
}

interface MobileOpenOrderCardProps {
  order: OpenOrder;
  readOnly: boolean;
  isCancelPending: boolean;
  onCancelOrder: (coin: string, oid: number) => void;
}

function MobileOpenOrderCard({
  order,
  readOnly,
  isCancelPending,
  onCancelOrder,
}: MobileOpenOrderCardProps) {
  const { size, limitPx, sizeText, priceText } = deriveOpenOrderAmounts(order);
  const originalSize =
    order.origSz !== undefined && order.origSz !== "" ? Number(order.origSz) : size;
  const trigger = getTriggerLabel(order);
  const role = tpSlRole(order);

  return (
    <article data-mobile-open-order="" className={CARD_CLASS}>
      <header className={OPEN_ORDER_GRID_CLASS}>
        <span className="truncate type-control font-semibold text-foreground">{order.coin}</span>
        <OpenOrderSideCell side={order.side} />
        <span className={OPEN_ORDER_NUMERIC_CELL_CLASS}>{sizeText}</span>
        <span className={OPEN_ORDER_NUMERIC_CELL_CLASS}>{priceText}</span>
      </header>

      <div className="flex flex-col">
        <FieldRow
          label="Type"
          value={readOnly ? "—" : getOrderType(order)}
          valueClassName={VALUE_CLASS}
        />
        <FieldRow
          label="Order Value"
          value={formatOrderValue(order, size, limitPx)}
          valueClassName={VALUE_CLASS}
        />
        {originalSize !== size && (
          <FieldRow
            label="Orig. Size"
            value={formatSize(originalSize)}
            valueClassName={VALUE_CLASS}
          />
        )}
        <FieldRow
          label="Reduce Only"
          value={order.reduceOnly === undefined ? "—" : order.reduceOnly ? "Yes" : "No"}
          valueClassName={VALUE_CLASS}
        />
        {trigger !== "—" && (
          <FieldRow label="Trigger" value={trigger} valueClassName={VALUE_CLASS} />
        )}
        {role !== "—" && <FieldRow label="TP/SL" value={role} valueClassName={VALUE_CLASS} />}
        <FieldRow label="Placed" value={formatTime(order.timestamp)} valueClassName={VALUE_CLASS} />
      </div>

      {!readOnly && (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => {
            onCancelOrder(order.coin, order.oid);
          }}
          disabled={isCancelPending}
        >
          Cancel
        </Button>
      )}
    </article>
  );
}

function MobileOpenOrderSkeletons() {
  return (
    <div className={LIST_CLASS}>
      <output aria-live="polite" aria-busy="true" className="sr-only">
        Loading data
      </output>
      {[0, 1].map((row) => (
        <div key={row} className={CARD_CLASS} aria-hidden="true">
          <Skeleton className="h-[1em] w-20" />
          <Skeleton className="h-[0.8em] w-full" />
          <Skeleton className="h-[0.8em] w-2/3" />
        </div>
      ))}
    </div>
  );
}

interface MobileOpenOrdersListProps {
  openOrders: readonly OpenOrder[] | undefined;
  isLoading: boolean;
  isError?: boolean | undefined;
  onRetry?: (() => void) | undefined;
  onCancelOrder: (coin: string, oid: number) => void;
  onCancelAll: () => void;
  isCancelPending: boolean;
  orderCount: number;
  /** A third party's account: render rows only, no cancel affordance. */
  readOnly?: boolean | undefined;
}

export function MobileOpenOrdersList({
  openOrders,
  isLoading,
  isError = false,
  onRetry,
  onCancelOrder,
  onCancelAll,
  isCancelPending,
  orderCount,
  readOnly = false,
}: MobileOpenOrdersListProps) {
  const orders = openOrders ?? [];
  const state = resolveRowStatus({ isLoading, isError, rowCount: orders.length });

  let body: ReactNode;
  if (state === "loading") {
    body = <MobileOpenOrderSkeletons />;
  } else if (state === "error") {
    body = (
      <ErrorState
        title="Couldn't load open orders"
        description="The open-orders request failed. Check your connection and try again."
        retryAction={onRetry}
        size="sm"
        className="py-4"
      />
    );
  } else if (state === "empty") {
    body = (
      <EmptyState title="No open orders — place an order to see it here" className="min-h-0 py-4" />
    );
  } else {
    body = (
      <div className="flex w-full min-w-0 flex-col gap-1">
        <OpenOrderColumnHeader />
        <div className={LIST_CLASS}>
          {orders.map((order) => (
            <MobileOpenOrderCard
              key={`${order.oid}-${order.coin}`}
              order={order}
              readOnly={readOnly}
              isCancelPending={isCancelPending}
              onCancelOrder={onCancelOrder}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <Surface
      as="section"
      surfaceRole="pane"
      data-account-part="open-orders"
      aria-label="Open Orders"
      className={PANEL_CLASS}
    >
      <AccountSectionHeader
        label="Open Orders"
        action={
          readOnly ? undefined : (
            <Button
              type="button"
              variant="outline"
              onClick={onCancelAll}
              disabled={orderCount === 0 || isCancelPending}
            >
              Cancel All
            </Button>
          )
        }
      />
      {body}
    </Surface>
  );
}
