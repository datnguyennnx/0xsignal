import { SubscriptionKey } from "./stream-identity";

export { replaceBookLevels } from "@/core/utils/hyperliquid";

/**
 * Order-book identity. Aggregation precision is part of the key: a raw feed and
 * a precision-aggregated one are different books and must never collide.
 */
export function orderbookStoreKey(symbol: string, nSigFigs?: number | null): string {
  return SubscriptionKey.orderbook(symbol, nSigFigs);
}
