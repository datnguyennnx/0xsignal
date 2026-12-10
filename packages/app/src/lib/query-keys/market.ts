import type { CalendarQuery } from "@0xsignal/shared";

export const marketKeys = {
  market: {
    all: ["market"] as const,
    meta: () => [...marketKeys.market.all, "meta"] as const,
    candles: (symbol: string, interval: string, limit: number) =>
      [...marketKeys.market.all, "candles", symbol, interval, limit] as const,
    /** REST seed for the live book; keyed by the store key, not the raw coin. */
    orderbookSeed: (storeKey: string) =>
      [...marketKeys.market.all, "orderbook", "seed", storeKey] as const,
  },

  calendar: {
    all: ["calendar"] as const,
    list: (q: CalendarQuery) =>
      [
        ...marketKeys.calendar.all,
        "list",
        q.from,
        q.to,
        q.impact,
        q.category,
        q.currency,
        q.limit,
      ] as const,
  },

  exchange: {
    all: ["exchange"] as const,
  },
} as const;

export const marketNamespacePolicy = {
  market: { root: marketKeys.market.all, privacy: "public", resyncOnWake: true },
  calendar: { root: marketKeys.calendar.all, privacy: "public", resyncOnWake: false },
  exchange: { root: marketKeys.exchange.all, privacy: "public", resyncOnWake: false },
} as const;
