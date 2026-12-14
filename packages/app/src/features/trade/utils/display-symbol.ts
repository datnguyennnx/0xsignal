import type { AggregatedMarket } from "@0xsignal/shared";

// Only perp labels carry a "-QUOTE" suffix worth rendering apart. Pair labels
// ("HFUN/USDC") are already readable pairs and must not be split or truncated.
export function splitDisplaySymbol(displaySymbol: string): { base: string; quote: string } {
  if (displaySymbol.includes("/")) return { base: displaySymbol, quote: "" };
  const [base, ...quoteParts] = displaySymbol.split("-");
  return { base, quote: quoteParts.join("-") };
}

/** Perps print "BASE-QUOTE"; slash pairs already read as a pair. */
export function marketPairLabel(
  tradeAsset: AggregatedMarket | undefined,
  displayName: string,
): string {
  const displaySymbol = tradeAsset?.displaySymbol;
  if (displaySymbol === undefined || displaySymbol === "") return displayName;
  const { base, quote } = splitDisplaySymbol(displaySymbol);
  return quote === "" ? base : `${base}-${quote}`;
}
