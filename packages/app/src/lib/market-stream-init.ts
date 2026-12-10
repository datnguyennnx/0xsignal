import type { MarketStreamFactory, MarketStreamPort } from "@/core/market-stream-port";

export interface MarketStreamBootStore {
  getClient: () => MarketStreamPort | null;
  register: (factory: MarketStreamFactory) => void;
  initialize: () => MarketStreamPort;
}

export function createMarketStreamBoot(
  store: MarketStreamBootStore,
  factory: MarketStreamFactory,
): () => MarketStreamPort | null {
  let initializing = false;

  return () => {
    const existing = store.getClient();
    if (existing !== null) return existing;
    if (initializing) return null;

    initializing = true;
    try {
      store.register(factory);
      return store.initialize();
    } finally {
      initializing = false;
    }
  };
}
