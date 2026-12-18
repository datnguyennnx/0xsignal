import { useEffect } from "react";
import { retainAllMids } from "./use-hyperliquid-ws";
import { useMarketDataStore, useStoredMidPrice } from "@/stores/use-market-data-store";

export { retainAllMids };

export function reportAllMidsError(error: Error): void {
  console.error("allMids WS error:", error);
}

/**
 * Subscribe to a single coin's mid. The selector returns a scalar, so a frame
 * that moves another coin does not re-render this consumer (AU7-01). All coin
 * consumers share one ref-counted `allMids` stream claim.
 *
 * @param coin - coin symbol as keyed in the `allMids` payload
 * @param enabled - whether the subscription is active (default true)
 */
export function useLiveMidPrice(coin: string, enabled = true): number | undefined {
  const active = enabled && coin !== "";
  const price = useStoredMidPrice(active ? coin : "");
  const client = useMarketDataStore((s) => s.marketStreamClient);

  useEffect(() => {
    if (!active || client === null) return () => {};
    return retainAllMids(client, reportAllMidsError);
  }, [active, client]);

  return price;
}
