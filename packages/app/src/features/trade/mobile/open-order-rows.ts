import type { OpenOrder } from "@0xsignal/shared";

import { formatSize } from "@/core/utils/formatters";

import { isPositionTpSlOrder } from "../components/open-orders-table-logic";
import { formatOrderPrice, getOrderType } from "../utils/trigger-utils";

/** ASSET | SIDE | SIZE | PRICE share one grid, so the header and every row line up. */
export const OPEN_ORDER_GRID_CLASS =
  "grid w-full min-w-0 grid-cols-[minmax(0,1fr)_3.25rem_minmax(0,1fr)_minmax(0,1.2fr)] items-baseline gap-x-2";

/** Size and price: the two numeric cells every mobile open-order row draws the same way. */
export const OPEN_ORDER_NUMERIC_CELL_CLASS = "text-right type-data tabular-nums text-foreground";

export function openOrderSideLabel(side: OpenOrder["side"]): "Buy" | "Sell" {
  return side === "B" ? "Buy" : "Sell";
}

export function openOrderSideClass(side: OpenOrder["side"]): string {
  return `type-label font-medium ${side === "B" ? "text-trade-up" : "text-trade-down"}`;
}

export interface OpenOrderAmounts {
  size: number;
  limitPx: number;
  sizeText: string;
  priceText: string;
}

/** Wire strings to the size/price values both mobile renderers show. */
export function deriveOpenOrderAmounts(order: OpenOrder): OpenOrderAmounts {
  const size = Number(order.sz);
  const limitPx = Number(order.limitPx);
  return {
    size,
    limitPx,
    sizeText: formatSize(size),
    priceText: formatOrderPrice(order, limitPx),
  };
}

export function tpSlRole(order: OpenOrder): string {
  if (!isPositionTpSlOrder(order)) return "—";
  const type = getOrderType(order);
  if (type.includes("Take Profit")) return "TP";
  if (type.includes("Stop")) return "SL";
  return "—";
}
