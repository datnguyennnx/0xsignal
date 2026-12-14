import type { HistoricalOrderEntry, OpenOrder } from "@0xsignal/shared";

import { formatPrice, formatSize } from "@/core/utils/formatters";
import { assignOrderRowKeys } from "@/core/utils/order-row-keys";

import { formatStatus, formatTime } from "../utils/shared-table-utils";
import { formatOrderValue, getOrderType, getTriggerLabel } from "../utils/trigger-utils";

const EMPTY_TEXT = "—";
const MARKET_TEXT = "Market";

interface KeyedOrderRow {
  readonly entry: HistoricalOrderEntry;
  readonly key: string;
}

/**
 * `assignOrderRowKeys` collapses identical payloads onto one key; keeping the
 * first occurrence means every mobile row owns a unique React key. Differing
 * payloads under the same oid keep their stable `#2`, `#3` suffixes.
 */
export function keyedOrderRows(
  orders: readonly HistoricalOrderEntry[] | undefined,
): KeyedOrderRow[] {
  if (orders === undefined) return [];

  const keys = assignOrderRowKeys(orders);
  const seen = new Set<string>();
  const rows: KeyedOrderRow[] = [];

  orders.forEach((entry, index) => {
    const key = keys[index];
    if (key === undefined || seen.has(key)) return;
    seen.add(key);
    rows.push({ entry, key });
  });

  return rows;
}

/** Every value the mobile order-history card prints, so the card holds no derivation. */
export interface OrderHistoryFields {
  readonly orderType: string;
  readonly showsDirection: boolean;
  readonly timeText: string;
  readonly statusText: string;
  readonly sizeText: string;
  readonly filledSizeText: string | null;
  readonly priceText: string;
  readonly orderValue: string;
  readonly reduceOnlyText: string;
  readonly triggerText: string;
}

function isTriggerOrderType(orderType: string): boolean {
  return orderType === "Stop Market" || orderType === "Take Profit Market";
}

function originalSize(order: OpenOrder, remainingSz: number): number {
  if (order.origSz === undefined || order.origSz === "") return remainingSz;
  return Number(order.origSz);
}

function orderSizeText(remainingSz: number): string {
  return remainingSz === 0 ? EMPTY_TEXT : formatSize(remainingSz);
}

function orderValueText(
  order: OpenOrder,
  isTrigger: boolean,
  remainingSz: number,
  limitPx: number,
): string {
  if (isTrigger) return MARKET_TEXT;
  if (remainingSz === 0) return EMPTY_TEXT;
  return formatOrderValue(order, remainingSz, limitPx);
}

function triggerText(order: OpenOrder, isTrigger: boolean, isFilled: boolean): string {
  if (!isTrigger) return "N/A";
  return isFilled ? "Triggered" : getTriggerLabel(order);
}

export function deriveOrderHistoryFields(entry: HistoricalOrderEntry): OrderHistoryFields {
  const { order } = entry;
  const orderType = getOrderType(order);
  const isTrigger = isTriggerOrderType(orderType);
  const isFilled = entry.status === "filled";
  const remainingSz = Number(order.sz) || 0;
  const limitPx = Number(order.limitPx) || 0;

  return {
    orderType,
    showsDirection: order.dir !== undefined && order.dir !== "",
    timeText: formatTime(entry.statusTimestamp),
    statusText: formatStatus(entry.status),
    sizeText: orderSizeText(remainingSz),
    filledSizeText: isFilled ? formatSize(originalSize(order, remainingSz)) : null,
    priceText: isTrigger ? MARKET_TEXT : formatPrice(limitPx),
    orderValue: orderValueText(order, isTrigger, remainingSz, limitPx),
    reduceOnlyText: order.reduceOnly === true ? "Yes" : "No",
    triggerText: triggerText(order, isTrigger, isFilled),
  };
}
