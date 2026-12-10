import type { WhalePositionsQuery } from "@0xsignal/shared";

const MARK_BUCKET_PRECISION = 4;

/**
 * Four significant figures collapse adjacent ticks into one cache key; a missing
 * mark gets a stable sentinel instead of churning the key on every poll.
 */
export function markBucket(markPx: number | null | undefined): string {
  if (markPx === null || markPx === undefined || !Number.isFinite(markPx) || markPx <= 0) {
    return "na";
  }
  return String(Number(markPx.toPrecision(MARK_BUCKET_PRECISION)));
}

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
    coinSummary: (coin: string, markPx: number | null | undefined, address?: string | null) =>
      [...whalesKeys.whales.all, "coinSummary", coin, markBucket(markPx), address ?? null] as const,
  },
} as const;

export const whalesNamespacePolicy = {
  whales: { root: whalesKeys.whales.all, privacy: "viewer", resyncOnWake: true },
} as const;
