import { parseSymbol } from "@0xsignal/shared";

export type InstrumentKind = "perp" | "spot";

export interface Instrument {
  readonly kind: InstrumentKind;
  readonly base: string;
  readonly quote: string;
  readonly symbol: string;
}

export const QUOTE_ASSET = "USDC";

export const CHART_CANDLE_LIMIT = 250;

export const isQuoteAsset = (coin: string): boolean => coin.toUpperCase() === QUOTE_ASSET;

const spotBase = (coin: string): string => {
  const separator = coin.includes("/") ? "/" : coin.includes("-") ? "-" : null;
  if (separator === null) return coin;
  const cut = coin.lastIndexOf(separator);
  return cut === -1 ? coin : coin.slice(0, cut);
};

export function parseInstrument(symbol: string): Instrument {
  const parsed = parseSymbol(symbol);
  if (parsed.kind === "spot") {
    return {
      kind: "spot",
      base: spotBase(parsed.coin),
      quote: parsed.quote ?? QUOTE_ASSET,
      symbol: parsed.coin,
    };
  }
  return { kind: "perp", base: parsed.coin, quote: QUOTE_ASSET, symbol: parsed.coin };
}

export const isSpot = (subject: string | { readonly marketType: InstrumentKind }): boolean =>
  typeof subject === "string"
    ? parseInstrument(subject).kind === "spot"
    : subject.marketType === "spot";

export interface CandleKey {
  readonly symbol: string;
  readonly interval: string;
}

export const encodeCandleKey = (symbol: string, interval: string): string =>
  `${symbol}:${interval}`;

export function decodeCandleKey(key: string): CandleKey | null {
  const separator = key.lastIndexOf(":");
  if (separator <= 0 || separator === key.length - 1) return null;
  return { symbol: key.slice(0, separator), interval: key.slice(separator + 1) };
}

const PRICE_SUBJECT_PREFIX = "price:";

export const priceSubject = <S extends string>(symbol: S): `price:${S}` =>
  `${PRICE_SUBJECT_PREFIX}${symbol}`;

export function parsePriceSubject(subject: string): string | null {
  return subject.startsWith(PRICE_SUBJECT_PREFIX)
    ? subject.slice(PRICE_SUBJECT_PREFIX.length)
    : null;
}
