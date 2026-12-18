import type { WhalePositionsQuery } from "@0xsignal/shared";

export const whalesKeys = {
  whales: {
    all: ["whales"] as const,
    portfolio: (address: string) => [...whalesKeys.whales.all, "portfolio", address] as const,
    clearinghouseState: (address: string) =>
      [...whalesKeys.whales.all, "clearinghouseState", address] as const,
    spotClearinghouseState: (address: string) =>
      [...whalesKeys.whales.all, "spotClearinghouseState", address] as const,
    openOrders: (address: string) => [...whalesKeys.whales.all, "openOrders", address] as const,
    historicalOrders: (address: string) =>
      [...whalesKeys.whales.all, "historicalOrders", address] as const,
    fills: (address: string) => [...whalesKeys.whales.all, "fills", address] as const,
    userFunding: (address: string, startTime?: number, endTime?: number) =>
      [...whalesKeys.whales.all, "userFunding", address, startTime, endTime] as const,
    vaultEquities: (address: string) =>
      [...whalesKeys.whales.all, "vaultEquities", address] as const,
    positions: (q: WhalePositionsQuery) =>
      [
        ...whalesKeys.whales.all,
        "positions",
        q.symbol,
        q.side,
        q.pnlMin,
        q.pnlMax,
        q.fundingMin,
        q.sort,
        q.limit,
        q.cursor,
      ] as const,
    coin: (coin: string) => [...whalesKeys.whales.all, "coin", coin] as const,
    coinSummary: (coin: string, address?: string | null) =>
      [...whalesKeys.whales.all, "coinSummary", coin, address ?? null] as const,
  },
} as const;

export const whalesNamespacePolicy = {
  whales: { root: whalesKeys.whales.all, privacy: "viewer", resyncOnWake: true },
} as const;
