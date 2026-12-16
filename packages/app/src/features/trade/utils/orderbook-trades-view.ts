import { formatClockTime, formatPriceWithNSigFigs, formatSize } from "@/core/utils/formatters";
import { occurrenceKey } from "../lib/order-history-rows";
import { type TradeTick } from "../lib/trade-tick";
import { ROW_HEIGHT_CLASS } from "./orderbook-utils";

const tradeSideClass = (side: "buy" | "sell"): string =>
  side === "buy" ? "text-trade-up" : "text-trade-down";

export const TRADE_ROW_CLASS = `${ROW_HEIGHT_CLASS} flex items-center px-2 gap-1 type-data tabular-nums shrink-0`;

function exchangeTxUrl(hash: string): string {
  return `https://app.hyperliquid.xyz/explorer/tx/${hash}`;
}

interface TradeRowView {
  readonly price: number;
  readonly priceText: string;
  readonly sizeText: string;
  readonly timeText: string;
  readonly side: "buy" | "sell";
  readonly sideClass: string;
  readonly link: string | null;
  readonly ariaLabel: string;
}

interface TradeRow {
  readonly key: string;
  readonly view: TradeRowView;
}

function tradeRowView(tick: TradeTick, baseSymbol: string, nSigFigs: number): TradeRowView {
  const priceText = formatPriceWithNSigFigs(tick.px, nSigFigs);
  const sizeText = formatSize(tick.sz);
  const timeText = formatClockTime(tick.time);
  const sideName = tick.side === "buy" ? "Buy" : "Sell";

  return {
    price: tick.px,
    priceText,
    sizeText,
    timeText,
    side: tick.side,
    sideClass: tradeSideClass(tick.side),
    link: tick.hash === null ? null : exchangeTxUrl(tick.hash),
    ariaLabel: `${sideName} ${sizeText} ${baseSymbol} at ${priceText}, ${timeText}`,
  };
}

export function buildTradeRows(
  ticks: readonly TradeTick[],
  baseSymbol: string,
  nSigFigs: number,
): readonly TradeRow[] {
  const occurrences = new Map<string, number>();

  return ticks.map((tick) => {
    const identity =
      tick.tid === null ? `${tick.time}-${tick.px}-${tick.sz}-${tick.side}` : `tid:${tick.tid}`;
    const seen = occurrences.get(identity) ?? 0;
    occurrences.set(identity, seen + 1);

    return {
      key: occurrenceKey(identity, seen + 1),
      view: tradeRowView(tick, baseSymbol, nSigFigs),
    };
  });
}
