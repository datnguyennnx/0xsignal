import { coinKey } from "./coin-identity";

/**
 * Whale filters compare case-insensitively; delegate to the canonical coin key
 * so spaced input and builder punctuation resolve like the market index.
 */
export function normalizeWhaleSymbol(value: string): string {
  return coinKey(value);
}

export function resolveWhaleSymbol(input: string, knownSymbols: readonly string[]): string {
  const normalized = normalizeWhaleSymbol(input);
  if (normalized === "") return "";
  const match = knownSymbols.find((symbol) => normalizeWhaleSymbol(symbol) === normalized);
  return match ?? normalized;
}
