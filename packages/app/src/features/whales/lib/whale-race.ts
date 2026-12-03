import type { WhalePosition } from "@0xsignal/shared";

export interface WhaleRaceSide {
  wallets: number;
  positions: number;
  notionalUsd: number;
}

export interface WhaleRace {
  wallets: number;
  positions: number;
  long: WhaleRaceSide;
  short: WhaleRaceSide;
  missingLiquidationPx: number;
}

function walletKey(address: string): string {
  return address.trim().toLowerCase();
}

function hasLiquidationPrice(value: string | undefined): boolean {
  if (value === undefined || value === "") return false;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0;
}

export function buildWhaleRace(rows: readonly WhalePosition[]): WhaleRace {
  const wallets = new Set<string>();
  const sideWallets: Record<"long" | "short", Set<string>> = {
    long: new Set(),
    short: new Set(),
  };
  const sidePositions = { long: 0, short: 0 };
  const sideNotional = { long: 0, short: 0 };
  let missingLiquidationPx = 0;

  for (const row of rows) {
    const key = walletKey(row.userAddress);
    wallets.add(key);

    const side = row.side === "buy" ? "long" : "short";
    sideWallets[side].add(key);
    sidePositions[side] += 1;
    sideNotional[side] += row.notionalUsd;

    if (!hasLiquidationPrice(row.liquidationPx)) missingLiquidationPx += 1;
  }

  return {
    wallets: wallets.size,
    positions: rows.length,
    long: {
      wallets: sideWallets.long.size,
      positions: sidePositions.long,
      notionalUsd: sideNotional.long,
    },
    short: {
      wallets: sideWallets.short.size,
      positions: sidePositions.short,
      notionalUsd: sideNotional.short,
    },
    missingLiquidationPx,
  };
}

export function hiddenWhaleCount(shown: number, total: number): number {
  if (!Number.isFinite(shown) || !Number.isFinite(total)) return 0;
  return Math.max(0, Math.trunc(total) - Math.max(0, Math.trunc(shown)));
}

/** The honest "+N more" label: null when every whale card is already shown. */
export function moreWhalesLabel(shown: number, total: number): string | null {
  const hidden = hiddenWhaleCount(shown, total);
  return hidden === 0 ? null : `+${hidden} more`;
}
