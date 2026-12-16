import { useMemo, useState } from "react";
import { normalizeSymbol } from "@0xsignal/shared";

import type { TradeTick } from "@/core/market-stream-port";
import { isSigFigs } from "@/core/utils/formatters";
import { orderbookStoreKey } from "@/features/trade/lib/orderbook-book";
import {
  useMarketDataStore,
  useStoredMidPrice,
  type MarketDataState,
} from "@/stores/use-market-data-store";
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

const positiveOrUndefined = (value: number | undefined): number | undefined =>
  value !== undefined && value > 0 ? value : undefined;

/** Reads top-of-book primitives from the stream-owned store; it opens and retains no book. */
export function useBestBidAsk(symbol: string): TopOfBook {
  const coin = useMemo(() => normalizeSymbol(symbol), [symbol]);
  const nSigFigs = useTradeUIStore((state) => state.nSigFigs);
  const key = orderbookStoreKey(coin, isSigFigs(nSigFigs) ? nSigFigs : null);
  const bestBid = useMarketDataStore((state) =>
    positiveOrUndefined(state.orderbookData[key]?.bids[0]?.price),
  );
  const bestAsk = useMarketDataStore((state) =>
    positiveOrUndefined(state.orderbookData[key]?.asks[0]?.price),
  );

  return useMemo(() => ({ bestBid, bestAsk }), [bestBid, bestAsk]);
}

interface MidToneState {
  readonly mid: number | undefined;
  readonly tone: LastPriceTone;
}

const INITIAL_MID_STATE: MidToneState = { mid: undefined, tone: "neutral" };

const selectLatestTrade = (state: MarketDataState, coin: string): TradeTick | undefined =>
  coin === "" ? undefined : state.trades[coin]?.[0];

function toneFromMid(current: MidToneState, mid: number): LastPriceTone {
  if (current.mid === undefined || mid === current.mid) return current.tone;
  return mid > current.mid ? "up" : "down";
}

function resolveMidState(current: MidToneState, mid: number | undefined): MidToneState {
  if (mid === undefined || mid === current.mid) return current;
  return { mid, tone: toneFromMid(current, mid) };
}

const hitsAsk = (trade: TradeTick, bestAsk: number | undefined): boolean =>
  trade.side === "buy" || (bestAsk !== undefined && trade.px >= bestAsk);

const hitsBid = (trade: TradeTick, bestBid: number | undefined): boolean =>
  trade.side === "sell" || (bestBid !== undefined && trade.px <= bestBid);

function resolveTradeTone(
  trade: TradeTick | undefined,
  { bestBid, bestAsk }: TopOfBook,
): LastPriceTone | undefined {
  if (trade === undefined) return undefined;
  if (hitsAsk(trade, bestAsk)) return "up";
  if (hitsBid(trade, bestBid)) return "down";
  return undefined;
}

/**
 * Tones the last price the way a tape does: the newest trade's side against the book it hit, and
 * the mid's previous value when no tape has arrived.
 */
export function useLastPriceTone(symbol: string, top: TopOfBook): LastPriceTone {
  const coin = useMemo(() => normalizeSymbol(symbol), [symbol]);
  const lastTrade = useMarketDataStore((state) => selectLatestTrade(state, coin));
  const mid = useStoredMidPrice(coin);
  const [midState, setMidState] = useState<MidToneState>(INITIAL_MID_STATE);
  const nextState = resolveMidState(midState, mid);
  if (nextState !== midState) setMidState(nextState);
  return resolveTradeTone(lastTrade, top) ?? nextState.tone;
}
