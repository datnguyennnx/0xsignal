import type { WhaleLiquidationSide } from "@0xsignal/shared";

import {
  formatCompactUsd,
  formatPriceWithNSigFigs,
  formatSignedPercent,
  RAW_PRICE_NSIG_FIGS,
  truncateAddress,
} from "@/core/utils/formatters";
import type { ChartPriceLine } from "@/features/chart/lib/price-lines";

import type { AtRiskLine, LadderLine, LiquidationLadder } from "./liquidation-ladder";
import { moreWhalesLabel, type WhaleRace } from "./whale-race";

/** S7 already caps each side at six; the subject pin shares the same total. */
const MAX_CHART_LINES = 12;

export interface SubjectPin {
  side: WhaleLiquidationSide;
  price: number;
  notionalUsd?: number | undefined;
  address?: string | undefined;
}

function usableMark(markPx: number | null): number | null {
  return markPx !== null && Number.isFinite(markPx) && markPx > 0 ? markPx : null;
}

function sideName(side: WhaleLiquidationSide): "Long" | "Short" {
  return side === "long" ? "Long" : "Short";
}

function priceLabel(price: number): string {
  return `$${formatPriceWithNSigFigs(price, RAW_PRICE_NSIG_FIGS)}`;
}

/** A long's liquidation sits below the mark and a short's above it; the sign is the side. */
export function signedDistancePct(side: WhaleLiquidationSide, distancePct: number): number {
  const magnitude = Math.abs(distancePct);
  return side === "long" ? -magnitude : magnitude;
}

export function signedDistanceLabel(side: WhaleLiquidationSide, distancePct: number): string {
  return formatSignedPercent(signedDistancePct(side, distancePct));
}

function distanceFrom(price: number, markPx: number): number {
  return (Math.abs(price - markPx) / markPx) * 100;
}

function compareLines(left: LadderLine, right: LadderLine): number {
  if (left.distancePct !== right.distancePct) return left.distancePct - right.distancePct;
  if (left.side !== right.side) return left.side === "long" ? -1 : 1;
  return left.price - right.price;
}

function crowdLine(line: LadderLine): ChartPriceLine {
  const whales = line.walletCount === 1 ? "1 whale" : `${line.walletCount} whales`;
  return {
    id: `whale:${line.side}:${line.price}`,
    price: line.price,
    tone: "muted",
    emphasis: "crowd",
    title: `${whales} · ${sideName(line.side)} liq ${priceLabel(line.price)} · ${signedDistanceLabel(line.side, line.distancePct)}`,
    axisLabelVisible: true,
  };
}

function subjectLine(subject: SubjectPin, markPx: number): ChartPriceLine | null {
  if (!Number.isFinite(subject.price) || subject.price <= 0) return null;
  return {
    id: "whale:subject",
    price: subject.price,
    tone: "accent",
    emphasis: "subject",
    title: `This whale · ${sideName(subject.side)} liq ${priceLabel(subject.price)} · ${signedDistanceLabel(subject.side, distanceFrom(subject.price, markPx))}`,
    dashed: true,
    axisLabelVisible: true,
  };
}

/** Dedupe by price: two lines on one price would overprint, and the subject pin wins the slot. */
function uniqueCrowdLines(ladder: LiquidationLadder, subjectPrice: number | null): LadderLine[] {
  const seen = new Set<number>();
  const lines: LadderLine[] = [];

  for (const line of [...ladder.long, ...ladder.short]) {
    if (!Number.isFinite(line.price) || line.price <= 0) continue;
    if (line.price === subjectPrice || seen.has(line.price)) continue;
    seen.add(line.price);
    lines.push(line);
  }

  return lines.toSorted(compareLines);
}

export interface WhaleChartLinesInput {
  ladder: LiquidationLadder;
  markPx: number | null;
  subject?: SubjectPin | null | undefined;
}

export function buildWhaleChartLines({
  ladder,
  markPx,
  subject,
}: WhaleChartLinesInput): ChartPriceLine[] {
  const mark = usableMark(markPx);
  if (mark === null) return [];

  const pin = subject ?? null;
  const pinLine = pin === null ? null : subjectLine(pin, mark);
  const crowdCap = pinLine === null ? MAX_CHART_LINES : MAX_CHART_LINES - 1;
  const crowd = uniqueCrowdLines(ladder, pinLine?.price ?? null)
    .slice(0, crowdCap)
    .map((line) => crowdLine(line));

  return pinLine === null ? crowd : [...crowd, pinLine];
}

interface RaceHeaderLabels {
  whales: string;
  split: string;
  positions: string;
  coverage: string | null;
  more: string | null;
}

/** Counts come from the wallet aggregate; positions are a separate subline, never the headline. */
export function raceHeaderLabels(race: WhaleRace, shownCards: number): RaceHeaderLabels {
  const missing = race.missingLiquidationPx;
  return {
    whales: race.wallets === 1 ? "1 whale" : `${race.wallets} whales`,
    split: `${formatCompactUsd(race.long.notionalUsd)} long / ${formatCompactUsd(race.short.notionalUsd)} short`,
    positions: race.positions === 1 ? "1 position" : `${race.positions} positions`,
    coverage:
      missing <= 0
        ? null
        : missing === 1
          ? "1 position has no liq price"
          : `${missing} positions have no liq price`,
    more: moreWhalesLabel(shownCards, race.wallets),
  };
}

interface CascadeCandidate {
  side: WhaleLiquidationSide;
  price: number;
  distancePct: number;
  notionalUsd: number;
  wallets: string[];
  walletCount: number;
  isSubject: boolean;
}

function walletKey(address: string): string {
  return address.trim().toLowerCase();
}

function includesWallet(wallets: readonly string[], key: string): boolean {
  return wallets.some((wallet) => walletKey(wallet) === key);
}

function compareCandidates(left: CascadeCandidate, right: CascadeCandidate): number {
  if (left.distancePct !== right.distancePct) return left.distancePct - right.distancePct;
  if (left.side !== right.side) return left.side === "long" ? -1 : 1;
  return left.price - right.price;
}

function walletLabel(address: string, walletCount: number): string {
  if (address === "") return "—";
  const short = truncateAddress(address);
  return walletCount > 1 ? `${short} +${walletCount - 1}` : short;
}

function subjectCandidate(
  subject: SubjectPin,
  markPx: number | null,
  subjectAddress: string | null,
): CascadeCandidate | null {
  if (!Number.isFinite(subject.price) || subject.price <= 0) return null;

  const mark = usableMark(markPx);
  if (mark === null) return null;

  const address = subject.address ?? subjectAddress ?? "";
  const notional = subject.notionalUsd ?? 0;

  return {
    side: subject.side,
    price: subject.price,
    distancePct: distanceFrom(subject.price, mark),
    notionalUsd: Number.isFinite(notional) && notional > 0 ? notional : 0,
    wallets: address === "" ? [] : [address],
    walletCount: address === "" ? 0 : 1,
    isSubject: true,
  };
}

export interface CascadeRowsInput {
  atRisk: readonly AtRiskLine[];
  markPx: number | null;
  subject?: SubjectPin | null | undefined;
  subjectAddress?: string | null | undefined;
}

interface CascadeRow {
  id: string;
  side: WhaleLiquidationSide;
  address: string;
  walletLabel: string;
  liquidationLabel: string;
  distanceLabel: string;
  notionalLabel: string;
  cumulativeLabel: string;
  isSubject: boolean;
}

/** Cumulative is recomputed after sorting, so it always describes the rows actually shown. */
export function buildCascadeRows({
  atRisk,
  markPx,
  subject,
  subjectAddress,
}: CascadeRowsInput): CascadeRow[] {
  const subjectKey =
    subjectAddress === undefined || subjectAddress === null || subjectAddress === ""
      ? null
      : walletKey(subjectAddress);

  const candidates: CascadeCandidate[] = [];
  for (const line of atRisk) {
    const duplicate = candidates.some(
      (candidate) => candidate.side === line.side && candidate.price === line.price,
    );
    if (duplicate) continue;
    candidates.push({
      side: line.side,
      price: line.price,
      distancePct: line.distancePct,
      notionalUsd: line.notionalUsd,
      wallets: line.wallets,
      walletCount: line.walletCount,
      isSubject: subjectKey !== null && includesWallet(line.wallets, subjectKey),
    });
  }

  const pin =
    subject === null || subject === undefined
      ? null
      : subjectCandidate(subject, markPx, subjectKey);
  if (pin !== null) {
    const duplicate = candidates.find(
      (candidate) => candidate.side === pin.side && candidate.price === pin.price,
    );
    if (duplicate === undefined) candidates.push(pin);
    else duplicate.isSubject = true;
  }

  let cumulative = 0;
  return candidates.toSorted(compareCandidates).map((candidate) => {
    cumulative += candidate.notionalUsd;
    const address = candidate.wallets[0] ?? "";

    return {
      id: candidate.isSubject ? "cascade:subject" : `cascade:${candidate.side}:${candidate.price}`,
      side: candidate.side,
      address,
      walletLabel: walletLabel(address, candidate.walletCount),
      liquidationLabel: priceLabel(candidate.price),
      distanceLabel: signedDistanceLabel(candidate.side, candidate.distancePct),
      notionalLabel: formatCompactUsd(candidate.notionalUsd),
      cumulativeLabel: formatCompactUsd(cumulative),
      isSubject: candidate.isSubject,
    };
  });
}
