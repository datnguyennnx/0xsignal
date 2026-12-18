import type { AggregatedMarket } from "@0xsignal/shared";
import { normalizeSymbol } from "@0xsignal/shared";

const RANK_NON_DELISTED = 8;
const RANK_MAIN_DEX = 4;
const RANK_PERP = 2;
const RANK_RAW_COIN = 1;

const assetKey = (symbol: string): string => normalizeSymbol(symbol).toUpperCase();

export function assetKeyRank(market: AggregatedMarket, key: string): number | null {
  const normalized = assetKey(key);
  const rawMatch = assetKey(market.rawCoin) === normalized;
  const coinMatch = assetKey(market.coin) === normalized;
  if (!rawMatch && !coinMatch) return null;

  let rank = 0;
  if (!market.isDelisted) rank += RANK_NON_DELISTED;
  if (market.dexPrefix === null || market.dexPrefix === "") rank += RANK_MAIN_DEX;
  if (market.marketType === "perp") rank += RANK_PERP;
  if (rawMatch) rank += RANK_RAW_COIN;
  return rank;
}

/** Indexes by both identifiers: rawCoin keeps HIP-3/spot distinct, coin tolerates suffixes. */
export function buildAssetIndexMap(markets: readonly AggregatedMarket[]): Map<string, number> {
  const map = new Map<string, number>();
  const ranks = new Map<string, number>();
  for (const market of markets) {
    for (const key of [assetKey(market.rawCoin), assetKey(market.coin)]) {
      const rank = assetKeyRank(market, key);
      const current = ranks.get(key);
      if (rank === null || (current !== undefined && rank <= current)) continue;
      map.set(key, market.assetId);
      ranks.set(key, rank);
    }
  }
  return map;
}

export function resolveAssetIndex(map: ReadonlyMap<string, number>, symbol: string): number | null {
  return map.get(assetKey(symbol)) ?? null;
}
