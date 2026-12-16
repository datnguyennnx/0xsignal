import type { WhalePosition } from "@0xsignal/shared";

/** Formatter instances are immutable: build them once, reuse them for every cell and frame. */
const ENTRY_TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatEntryTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return ENTRY_TIME_FORMATTER.format(date);
}

export interface WhalePositionRowProps {
  position: WhalePosition;
  index: number;
  onSelectWallet: (address: string) => void;
  onOpenCoin: (coin: string) => void;
}

/** Compare the scalars the row prints; a refetch hands every row a fresh object. */
export function areWhalePositionValuesEqual(a: WhalePosition, b: WhalePosition): boolean {
  if (a === b) return true;
  return (
    a.userAddress === b.userAddress &&
    a.coin === b.coin &&
    a.side === b.side &&
    a.size === b.size &&
    a.notionalUsd === b.notionalUsd &&
    a.entryPx === b.entryPx &&
    a.liquidationPx === b.liquidationPx &&
    a.markPrice === b.markPrice &&
    a.marginUsd === b.marginUsd &&
    a.leverageType === b.leverageType &&
    a.fundingFee === b.fundingFee &&
    a.unrealizedPnl === b.unrealizedPnl &&
    a.unrealizedPnlPct === b.unrealizedPnlPct &&
    a.entryTime === b.entryTime
  );
}

/**
 * Callbacks are stable action ports, so re-created handlers must not re-render rows.
 * The row compares its rank and printed values instead.
 */
export function areWhaleRowPropsEqual(
  prev: WhalePositionRowProps,
  next: WhalePositionRowProps,
): boolean {
  return prev.index === next.index && areWhalePositionValuesEqual(prev.position, next.position);
}
