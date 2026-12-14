import { useEffect, useMemo, useRef, useState } from "react";
import { normalizeSymbol } from "@0xsignal/shared";

import { isSigFigs } from "@/core/utils/formatters";
import { orderbookStoreKey } from "@/features/trade/lib/orderbook-book";
import { useOrderbookData, useStoredMidPrice, useTrades } from "@/stores/use-market-data-store";
import { useTradeUIStore } from "@/stores/use-trade-ui-store";

export type LastPriceTone = "up" | "down" | "neutral";

export interface TopOfBook {
  readonly bestBid?: number | undefined;
  readonly bestAsk?: number | undefined;
}

const TONE_CLASS: Readonly<Record<LastPriceTone, string>> = {
  up: "text-data-up",
  down: "text-data-down",
  neutral: "text-foreground",
};

export const lastPriceToneClass = (tone: LastPriceTone): string => TONE_CLASS[tone];

/** The store already carries the top of book its own streams feed; this reads it, it opens none. */
export function useBestBidAsk(symbol: string): TopOfBook {
  const coin = useMemo(() => normalizeSymbol(symbol), [symbol]);
  const nSigFigs = useTradeUIStore((state) => state.nSigFigs);
  const book = useOrderbookData(orderbookStoreKey(coin, isSigFigs(nSigFigs) ? nSigFigs : null));

  return useMemo(() => {
    const bestBid = book?.bids.reduce((best, level) => Math.max(best, level.price), 0) ?? 0;
    const bestAsk =
      book?.asks.reduce(
        (best, level) => (best === 0 ? level.price : Math.min(best, level.price)),
        0,
      ) ?? 0;
    return {
      bestBid: bestBid > 0 ? bestBid : undefined,
      bestAsk: bestAsk > 0 ? bestAsk : undefined,
    };
  }, [book]);
}

/**
 * Tones the last price the way a tape does: the newest trade's side against the book it hit, and
 * the mid's previous value when no tape has arrived.
 */
export function useLastPriceTone(symbol: string, { bestBid, bestAsk }: TopOfBook): LastPriceTone {
  const coin = useMemo(() => normalizeSymbol(symbol), [symbol]);
  const lastTrade = useTrades(coin)?.[0];
  const mid = useStoredMidPrice(coin);
  const previousMidRef = useRef<number | null>(null);
  const [midTone, setMidTone] = useState<LastPriceTone>("neutral");

  useEffect(() => {
    if (mid === undefined) return;
    const previous = previousMidRef.current;
    previousMidRef.current = mid;
    if (previous === null || mid === previous) return;
    setMidTone(mid > previous ? "up" : "down");
  }, [mid]);

  if (lastTrade !== undefined) {
    if (lastTrade.side === "buy" || (bestAsk !== undefined && lastTrade.px >= bestAsk)) return "up";
    if (lastTrade.side === "sell" || (bestBid !== undefined && lastTrade.px <= bestBid))
      return "down";
  }

  return midTone;
}
