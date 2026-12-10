import { createBrowserMarketStreamClient } from "@/features/trade/lib/hl-market-stream";
import { createMarketStreamBoot } from "@/lib/market-stream-init";
import { useMarketDataStore } from "@/stores/use-market-data-store";

const ensureMarketStreamClient = createMarketStreamBoot(
  {
    getClient: () => useMarketDataStore.getState().marketStreamClient,
    register: (factory) => {
      useMarketDataStore.getState().registerMarketStreamFactory(factory);
    },
    initialize: () => {
      return useMarketDataStore.getState().initializeStreamClient();
    },
  },
  createBrowserMarketStreamClient,
);

export function startMarketStream(): void {
  ensureMarketStreamClient();
}
