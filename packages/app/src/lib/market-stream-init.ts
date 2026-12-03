import type { BrowserMarketStreamClient } from "@/features/trade/lib/hl-market-stream";
import { useMarketDataStore } from "@/stores/use-market-data-store";

/** Held only while the store action runs, so a re-entrant call cannot open a second socket. */
let initializing = false;

/**
 * Boot the shared market stream once per tab. The store keeps the singleton, so
 * a route change, a remount, or an HMR reload reuses the live client; a failed
 * factory leaves the slot empty, so the next call retries instead of pinning an
 * error. There is deliberately no teardown: the socket outlives every route.
 */
export function ensureMarketStreamClient(): BrowserMarketStreamClient | null {
  const state = useMarketDataStore.getState();
  if (state.marketStreamClient !== null) return state.marketStreamClient;
  if (initializing) return null;

  initializing = true;
  try {
    return state.initializeStreamClient();
  } finally {
    initializing = false;
  }
}
