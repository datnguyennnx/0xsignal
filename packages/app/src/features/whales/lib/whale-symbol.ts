export function normalizeWhaleSymbol(value: string): string {
  return value.replaceAll(/\s+/g, "").toUpperCase();
}

export function resolveWhaleSymbol(input: string, knownSymbols: readonly string[]): string {
  const normalized = normalizeWhaleSymbol(input);
  if (normalized === "") return "";
  const match = knownSymbols.find((symbol) => normalizeWhaleSymbol(symbol) === normalized);
  return match ?? normalized;
}
