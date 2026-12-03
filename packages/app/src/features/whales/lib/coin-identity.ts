/**
 * Hyperliquid names are case-sensitive: `kPEPE` is not `KPEPE`, builder perps
 * carry a lowercase dex prefix (`xyz:GOLD`), and spot ids are `@`-prefixed.
 * The canonical display form only strips wire whitespace.
 */
export function canonicalCoin(coin: string): string {
  return coin.trim();
}

/**
 * Equality form used by filters and query keys. The market index compares
 * `rawCoin` and `coin` upper-cased, so `BTC` and `btc` resolve to one market
 * while each display value keeps the case the wire sent.
 */
export function coinKey(coin: string): string {
  return canonicalCoin(coin).toUpperCase();
}

export function sameCoin(left: string, right: string): boolean {
  return coinKey(left) === coinKey(right);
}
