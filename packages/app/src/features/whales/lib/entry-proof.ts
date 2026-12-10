import type { HistoricalOrderEntry, UserFill } from "@0xsignal/shared";

import { coinKey } from "./coin-identity";

export { assignOrderRowKeys } from "@/core/utils/order-row-keys";

const DEFAULT_ENTRY_MARKER_LIMIT = 500;

export type EntrySide = "long" | "short";

interface EntryMarker {
  id: string;
  coin: string;
  side: EntrySide;
  price: number;
  time: number;
  dir: string;
}

/** `B` buys (long), `A` sells (short); a historical order carries no position of its own. */
function historicalOrderSide(entry: HistoricalOrderEntry): EntrySide {
  return entry.order.side === "B" ? "long" : "short";
}

/**
 * A focused view of the audit trail, never a replacement: reduce-only orders
 * invert the naive side reading, so callers must keep the unfiltered list one
 * toggle away.
 */
export function filterOrdersForCurrentSide(
  orders: readonly HistoricalOrderEntry[],
  currentSide: EntrySide | null,
  focus: boolean,
): HistoricalOrderEntry[] {
  if (!focus || currentSide === null) return orders.slice();
  return orders.filter((entry) => historicalOrderSide(entry) === currentSide);
}

function openSide(dir: string | undefined): EntrySide | null {
  if (dir === undefined || !dir.startsWith("Open")) return null;
  if (dir.includes("Short")) return "short";
  if (dir.includes("Long")) return "long";
  return null;
}

/**
 * Entry markers only. Exits stay out of this projection so the chart can draw
 * entries without implying a fill that closed exposure (dir starts with `Open`).
 */
export function entryMarkers(
  fills: readonly UserFill[],
  coinFilter?: string,
  limit: number = DEFAULT_ENTRY_MARKER_LIMIT,
): EntryMarker[] {
  const filterKey =
    coinFilter === undefined || coinFilter.trim() === "" ? null : coinKey(coinFilter);
  const cap = Number.isFinite(limit) ? Math.max(0, Math.trunc(limit)) : DEFAULT_ENTRY_MARKER_LIMIT;
  const seenTids = new Set<number>();
  const candidates: { fill: UserFill; side: EntrySide; price: number }[] = [];

  for (const fill of fills) {
    const side = openSide(fill.dir);
    if (side === null) continue;
    if (filterKey !== null && coinKey(fill.coin) !== filterKey) continue;

    const price = Number(fill.px);
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(fill.time)) continue;
    if (seenTids.has(fill.tid)) continue;

    seenTids.add(fill.tid);
    candidates.push({ fill, side, price });
  }

  candidates.sort(
    (left, right) => right.fill.time - left.fill.time || left.fill.tid - right.fill.tid,
  );

  return candidates
    .slice(0, cap)
    .map(({ fill, side, price }) => ({
      id: String(fill.tid),
      coin: fill.coin,
      side,
      price,
      time: fill.time,
      dir: fill.dir ?? "",
    }))
    .toSorted((left, right) => left.time - right.time);
}
