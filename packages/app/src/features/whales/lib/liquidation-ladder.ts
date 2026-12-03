import type { WhaleLiquidationSide, WhalePosition } from "@0xsignal/shared";

/** Same-side levels this close to the mark read as one shelf once drawn. */
const LADDER_COALESCE_PCT = 0.0015;

const DEFAULT_LADDER_LINES = 6;

export interface LadderLine {
  side: WhaleLiquidationSide;
  price: number;
  distancePct: number;
  notionalUsd: number;
  walletCount: number;
  wallets: string[];
}

export interface AtRiskLine extends LadderLine {
  cumulativeNotionalUsd: number;
}

export interface LiquidationLadder {
  long: LadderLine[];
  short: LadderLine[];
  atRisk: AtRiskLine[];
  subject: LadderLine | null;
  truncated: { long: boolean; short: boolean };
}

interface LiquidationLadderOptions {
  rows: readonly WhalePosition[];
  markPx: number | null;
  maxLines?: number;
  perSide?: Partial<Record<WhaleLiquidationSide, number>>;
  subjectAddress?: string | null;
}

interface LevelAccumulator {
  price: number;
  notionalUsd: number;
  wallets: Map<string, string>;
}

type SideLevels = Record<WhaleLiquidationSide, Map<number, LevelAccumulator>>;

function parseLiquidationPx(value: string | undefined): number | null {
  if (value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function walletKey(address: string): string {
  return address.trim().toLowerCase();
}

function emptyLadder(): LiquidationLadder {
  return {
    long: [],
    short: [],
    atRisk: [],
    subject: null,
    truncated: { long: false, short: false },
  };
}

function lineCap(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.trunc(value));
}

function addLevel(levels: Map<number, LevelAccumulator>, price: number, row: WhalePosition): void {
  const existing = levels.get(price);
  if (existing === undefined) {
    levels.set(price, {
      price,
      notionalUsd: row.notionalUsd,
      wallets: new Map([[walletKey(row.userAddress), row.userAddress]]),
    });
    return;
  }

  existing.notionalUsd += row.notionalUsd;
  existing.wallets.set(walletKey(row.userAddress), row.userAddress);
}

function toLine(side: WhaleLiquidationSide, level: LevelAccumulator, markPx: number): LadderLine {
  return {
    side,
    price: level.price,
    distancePct: (Math.abs(level.price - markPx) / markPx) * 100,
    notionalUsd: level.notionalUsd,
    walletCount: level.wallets.size,
    wallets: [...level.wallets.values()],
  };
}

function compareLines(left: LadderLine, right: LadderLine): number {
  const byDistance = left.distancePct - right.distancePct;
  if (byDistance !== 0) return byDistance;
  if (left.side !== right.side) return left.side === "long" ? -1 : 1;
  return left.price - right.price;
}

function coalesceSide(
  side: WhaleLiquidationSide,
  levels: ReadonlyMap<number, LevelAccumulator>,
  markPx: number,
): LadderLine[] {
  const exact = [...levels.values()].toSorted(
    (left, right) =>
      Math.abs(left.price - markPx) - Math.abs(right.price - markPx) || left.price - right.price,
  );

  const cohorts: (LevelAccumulator & { side: WhaleLiquidationSide })[] = [];

  for (const level of exact) {
    const cohort = cohorts.find(
      (candidate) => Math.abs(candidate.price - level.price) / markPx <= LADDER_COALESCE_PCT,
    );

    if (cohort === undefined) {
      cohorts.push({
        side,
        price: level.price,
        notionalUsd: level.notionalUsd,
        wallets: new Map(level.wallets),
      });
      continue;
    }

    const notionalUsd = cohort.notionalUsd + level.notionalUsd;
    if (notionalUsd > 0) {
      cohort.price =
        (cohort.price * cohort.notionalUsd + level.price * level.notionalUsd) / notionalUsd;
    }
    cohort.notionalUsd = notionalUsd;

    for (const [key, wallet] of level.wallets) cohort.wallets.set(key, wallet);
  }

  return cohorts.map((cohort) => toLine(side, cohort, markPx)).toSorted(compareLines);
}

export function buildLiquidationLadder(options: LiquidationLadderOptions): LiquidationLadder {
  const { markPx } = options;
  if (markPx === null || !Number.isFinite(markPx) || markPx <= 0) return emptyLadder();

  const subjectAddress = options.subjectAddress?.trim();
  const subjectKey =
    subjectAddress === undefined || subjectAddress === "" ? null : walletKey(subjectAddress);

  const levels: SideLevels = { long: new Map(), short: new Map() };
  const subjectLevels: SideLevels = { long: new Map(), short: new Map() };

  for (const row of options.rows) {
    const price = parseLiquidationPx(row.liquidationPx);
    if (price === null) continue;

    const side: WhaleLiquidationSide = row.side === "buy" ? "long" : "short";

    // A long liquidates below the mark and a short above it; the opposite side is a stale snapshot.
    if (side === "long" ? price >= markPx : price <= markPx) continue;

    const isSubject = subjectKey !== null && walletKey(row.userAddress) === subjectKey;
    addLevel((isSubject ? subjectLevels : levels)[side], price, row);
  }

  const defaultCap = lineCap(options.maxLines, DEFAULT_LADDER_LINES);
  const longCap = lineCap(options.perSide?.long, defaultCap);
  const shortCap = lineCap(options.perSide?.short, defaultCap);

  const longCoalesced = coalesceSide("long", levels.long, markPx);
  const shortCoalesced = coalesceSide("short", levels.short, markPx);
  const long = longCoalesced.slice(0, longCap);
  const short = shortCoalesced.slice(0, shortCap);

  let cumulativeNotionalUsd = 0;
  const atRisk: AtRiskLine[] = [];
  for (const line of [...long, ...short].toSorted(compareLines)) {
    cumulativeNotionalUsd += line.notionalUsd;
    atRisk.push({ ...line, cumulativeNotionalUsd });
  }

  const subject =
    [
      ...coalesceSide("long", subjectLevels.long, markPx),
      ...coalesceSide("short", subjectLevels.short, markPx),
    ].toSorted(compareLines)[0] ?? null;

  return {
    long,
    short,
    atRisk,
    subject,
    truncated: {
      long: longCoalesced.length > longCap,
      short: shortCoalesced.length > shortCap,
    },
  };
}
