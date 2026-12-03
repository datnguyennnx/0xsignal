import { useQuery } from "@tanstack/react-query";
import type { WhalePosition } from "@0xsignal/shared";

import { queryKeys } from "@/lib/query-keys";
import { getCoinPositions } from "@/services/api/whales";

const SHARE_PERCENT_FLOOR = 1;
const NO_ROWS: readonly WhalePosition[] = [];

/** One parser for every price string on the wire: Hyperliquid sends `"0"` for an unknown price. */
export function parsePx(value: string | undefined): number | null {
  if (value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function sharePercent(part: number, total: number): number | null {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return null;
  return (part / total) * 100;
}

export function sharePercentLabel(percent: number | null): string {
  if (percent === null || !Number.isFinite(percent)) return "—";
  if (percent < SHARE_PERCENT_FLOOR) return "<1%";
  // Truncated, not rounded: a side must never print `100.0%` while its twin reads `<1%`.
  return `${(Math.floor(percent * 10 + 1e-9) / 10).toFixed(1)}%`;
}

export function countLabel(count: number, noun: string): string {
  return count === 1 ? `1 ${noun}` : `${count} ${noun}s`;
}

/**
 * Open interest is one-sided: every contract has a long and a short holder, so
 * summing both tracked sides against it double-counts and can exceed 100%.
 */
export function trackedInterestAnchor(
  long: number,
  short: number,
  openInterestUsd: number | null,
): string | null {
  const percent = sharePercent(Math.max(long, short), openInterestUsd ?? 0);
  if (percent === null) return null;
  const side = long >= short ? "longs" : "shorts";
  const shown = percent < SHARE_PERCENT_FLOOR ? "<1%" : `${percent.toFixed(1)}%`;
  return `Tracked ${side} hold ${shown} of open interest`;
}

export function useCoinMarket(coin: string) {
  const query = useQuery({
    queryKey: queryKeys.whales.coin(coin),
    queryFn: () => getCoinPositions(coin),
    enabled: coin !== "",
  });

  const rows = query.data?.positions ?? NO_ROWS;

  return { ...query, rows };
}
