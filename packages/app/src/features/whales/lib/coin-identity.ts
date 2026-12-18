import { normalizeSymbol } from "@0xsignal/shared";

/**
 * Display form: Hyperliquid names are case-sensitive (`kPEPE` is not `KPEPE`),
 * builder perps carry a lowercase dex prefix (`xyz:GOLD`), and spot ids are
 * `@`-prefixed, so display only strips wire whitespace.
 */
export function canonicalCoin(coin: string): string {
  return coin.trim();
}

/**
 * Equality form used by filters, query keys and the market index. Delegates to
 * the shared wire normalizer, which folds case and suffix noise; `BTC` and `btc`
 * resolve to one market while display values keep the case the wire sent.
 */
export function coinKey(coin: string): string {
  return normalizeSymbol(coin).toUpperCase();
}

export function sameCoin(left: string, right: string): boolean {
  return coinKey(left) === coinKey(right);
}
