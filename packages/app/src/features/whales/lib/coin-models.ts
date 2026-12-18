import type {
  AggregatedMarket,
  WhaleCoinSummary,
  WhaleLiquidationRow,
  WhalePosition,
  WhaleSubjectRank,
} from "@0xsignal/shared";

import { assetKeyRank } from "@/features/trade/lib/asset-index";
import { isSpot } from "@/core/utils/instrument";
import { toAsyncState, type AsyncState } from "@/lib/async-state";

import {
  buildLiquidationLadder,
  parsePx,
  type AtRiskLine,
  type LiquidationLadder,
} from "./liquidation-ladder";
import { hiddenWhaleCount, moreWhalesLabel, type WhaleRace } from "./whale-race";

export { parsePx };

const SHARE_PERCENT_FLOOR = 1;
const CARD_LIMIT = 10;
const LADDER_LINES_PER_SIDE = 6;
const WHALE_LIMIT = 10;

export function parseWireNumber(value: string | undefined): number | null {
  if (value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function sharePercent(part: number, total: number): number | null {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return null;
  return (part / total) * 100;
}

export function sharePercentLabel(percent: number | null): string {
  if (percent === null || !Number.isFinite(percent)) return "—";
  if (percent < SHARE_PERCENT_FLOOR) return "<1%";
  return `${(Math.floor(percent * 10 + 1e-9) / 10).toFixed(1)}%`;
}

export function countLabel(count: number, noun: string): string {
  return count === 1 ? `1 ${noun}` : `${count} ${noun}s`;
}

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

export interface CoinAsset {
  asset: AggregatedMarket | undefined;
  liveMarkPx: number | null;
  markPx: number | null;
  prevDayPx: number | null;
  fundingRate: number | null;
  dayNtlVlm: number | null;
  openInterest: number | null;
}

export function resolveMidKey(asset: AggregatedMarket | undefined): string {
  if (asset === undefined) return "";
  return isSpot(asset) ? asset.name : asset.rawCoin;
}

export function deriveChange24h(livePrice: number | null, prevDayPx: number | null): number | null {
  if (
    livePrice === null ||
    prevDayPx === null ||
    !Number.isFinite(livePrice) ||
    livePrice <= 0 ||
    !Number.isFinite(prevDayPx) ||
    prevDayPx <= 0
  ) {
    return null;
  }

  const percent = ((livePrice - prevDayPx) / prevDayPx) * 100;
  return Number.isFinite(percent) ? percent : null;
}

export function resolveHeaderPrice(
  liveMid: number | null,
  liveMarkPx: number | null = null,
): number | null {
  for (const candidate of [liveMid, liveMarkPx]) {
    if (candidate !== null && Number.isFinite(candidate) && candidate > 0) return candidate;
  }
  return null;
}

export function resolveCoinAsset(
  markets: readonly AggregatedMarket[],
  coin: string,
): AggregatedMarket | undefined {
  if (coin === "") return undefined;

  const key = coin.toUpperCase();
  let best: AggregatedMarket | undefined;
  let bestRank = -1;
  for (const market of markets) {
    const rank = assetKeyRank(market, key);
    if (rank === null || rank <= bestRank) continue;
    best = market;
    bestRank = rank;
  }
  if (best !== undefined) return best;

  return markets.find((market) => market.name.toUpperCase() === key);
}

export interface WhaleCoinView {
  race: WhaleRace;
  ladder: LiquidationLadder;
  atRisk: AtRiskLine[];
  cards: WhalePosition[];
  hiddenCards: number;
  moreLabel: string | null;
  subject: WhaleSubjectRank | null;
  markPx: number | null;
}

function raceFromTotals(totals: WhaleCoinSummary["totals"]): WhaleRace {
  return {
    wallets: totals.wallets,
    positions: totals.positions,
    long: {
      wallets: totals.long.wallets,
      positions: totals.long.positions,
      notionalUsd: totals.long.notionalUsd,
    },
    short: {
      wallets: totals.short.wallets,
      positions: totals.short.positions,
      notionalUsd: totals.short.notionalUsd,
    },
    missingLiquidationPx: totals.missingLiquidationPx,
  };
}

function topCards(rows: readonly WhalePosition[]): WhalePosition[] {
  return rows.toSorted((left, right) => right.notionalUsd - left.notionalUsd).slice(0, CARD_LIMIT);
}

function ladderRowToPosition(row: WhaleLiquidationRow, coin: string): WhalePosition {
  return {
    userAddress: row.userAddress,
    coin,
    side: row.side === "long" ? "buy" : "sell",
    size: 0,
    notionalUsd: row.notionalUsd,
    entryPx: row.entryPx === null ? "0" : String(row.entryPx),
    liquidationPx: String(row.liquidationPx),
    unrealizedPnl: 0,
    unrealizedPnlPct: 0,
    entryTime: "",
  };
}

export function buildWhaleCoinView(
  summary: WhaleCoinSummary,
  subjectAddress?: string | null,
): WhaleCoinView {
  const ladder = buildLiquidationLadder({
    rows: [...summary.ladders.long, ...summary.ladders.short].map((row) =>
      ladderRowToPosition(row, summary.coin),
    ),
    markPx: summary.markPx,
    maxLines: LADDER_LINES_PER_SIDE,
    ...(subjectAddress === undefined ? {} : { subjectAddress }),
  });
  const cards = topCards(summary.topPositions);

  return {
    race: raceFromTotals(summary.totals),
    ladder,
    atRisk: ladder.atRisk,
    cards,
    hiddenCards: hiddenWhaleCount(cards.length, summary.totals.wallets),
    moreLabel: moreWhalesLabel(cards.length, summary.totals.wallets),
    subject: summary.subject ?? null,
    markPx: summary.markPx,
  };
}

function emptySummary(markPx: number | null): WhaleCoinSummary {
  return {
    coin: "",
    fetchedAt: "",
    markPx,
    totals: {
      wallets: 0,
      positions: 0,
      long: { wallets: 0, positions: 0, notionalUsd: 0 },
      short: { wallets: 0, positions: 0, notionalUsd: 0 },
      missingLiquidationPx: 0,
    },
    ladderTruncated: { long: false, short: false },
    ladders: { long: [], short: [] },
    topPositions: [],
    subject: null,
  };
}

export function emptyWhaleCoinView(markPx: number | null): WhaleCoinView {
  return buildWhaleCoinView(emptySummary(markPx));
}

export interface WhaleAggregate {
  long: number;
  short: number;
  firstSide: "long" | "short";
}

export interface WhaleRow {
  address: string;
  side: "long" | "short";
  notional: number;
}

export function toWhaleRows(rows: readonly WhalePosition[]): WhaleRow[] {
  const whales = new Map<string, WhaleAggregate>();

  for (const row of rows) {
    const side: "long" | "short" = row.side === "buy" ? "long" : "short";
    const key = row.userAddress.toLowerCase();
    const whale = whales.get(key);

    if (whale === undefined) {
      whales.set(key, {
        long: side === "long" ? row.notionalUsd : 0,
        short: side === "short" ? row.notionalUsd : 0,
        firstSide: side,
      });
      continue;
    }

    if (side === "long") whale.long += row.notionalUsd;
    else whale.short += row.notionalUsd;
  }

  return [...whales]
    .map(([address, whale]) => ({
      address,
      side:
        whale.long === whale.short ? whale.firstSide : whale.long > whale.short ? "long" : "short",
      notional: whale.long + whale.short,
    }))
    .toSorted((a, b) => b.notional - a.notional);
}

export interface WhaleCards {
  whales: readonly WhaleRow[];
  subjectAddress: string | undefined;
  subjectMeta:
    | {
        rank: number;
        total: number;
        side: "long" | "short";
        sharePercent: number;
      }
    | undefined;
}

export function toWhaleCards(
  rows: readonly WhaleRow[],
  whaleAddress: string | null,
  subject: WhaleSubjectRank | null,
): WhaleCards {
  const listed = rows.slice(0, WHALE_LIMIT);
  if (whaleAddress === null) {
    return { whales: listed, subjectAddress: undefined, subjectMeta: undefined };
  }

  const subjectAddress = whaleAddress.toLowerCase();
  const subjectRow = rows.find((whale) => whale.address === subjectAddress);
  const subjectMeta: WhaleCards["subjectMeta"] =
    subject === null
      ? undefined
      : {
          rank: subject.rank,
          total: subject.walletCount,
          side: subject.side,
          sharePercent: subject.sharePct,
        };

  return {
    whales:
      subjectRow === undefined || listed.includes(subjectRow) ? listed : [...listed, subjectRow],
    subjectAddress,
    subjectMeta,
  };
}

export interface CrowdStateInput {
  coin: string;
  rows: readonly WhalePosition[];
  hasSubject: boolean;
  hasData: boolean;
  isPending: boolean;
  isError: boolean;
}

export function crowdState(input: CrowdStateInput): AsyncState<readonly WhalePosition[]> {
  if (input.hasSubject) return { status: "ready", data: input.rows, stale: false };

  return toAsyncState<readonly WhalePosition[]>({
    enabled: input.coin !== "",
    isPending: input.isPending,
    isError: input.isError,
    data: input.hasData ? input.rows : undefined,
    isEmpty: (positions) => positions.length === 0,
    emptyReason: "first-use",
  });
}

export interface WhalePositionsPageLike {
  readonly positions: readonly WhalePosition[];
}

export function whalePositionRowKey(position: WhalePosition): string {
  return `${position.userAddress}-${position.coin}-${position.entryTime}`;
}

const EMPTY_WHALE_POSITIONS: WhalePosition[] = [];
const dedupedPositionsByPages = new WeakMap<
  ReadonlyArray<WhalePositionsPageLike>,
  WhalePosition[]
>();

export function dedupeWhalePositions(
  pages: ReadonlyArray<WhalePositionsPageLike> | undefined,
): WhalePosition[] {
  if (pages === undefined) return EMPTY_WHALE_POSITIONS;

  const cached = dedupedPositionsByPages.get(pages);
  if (cached !== undefined) return cached;

  const seen = new Set<string>();
  const rows: WhalePosition[] = [];
  for (const page of pages) {
    for (const position of page.positions) {
      const key = whalePositionRowKey(position);
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push(position);
    }
  }
  dedupedPositionsByPages.set(pages, rows);
  return rows;
}

export interface WhalePositionsRefetchState {
  readonly state?:
    | {
        readonly data?:
          | {
              readonly pages?: readonly unknown[];
            }
          | undefined;
      }
    | undefined;
}

export function whalePositionsRefetchInterval(query?: WhalePositionsRefetchState): number | false {
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return false;

  const pageCount = query?.state?.data?.pages?.length ?? 0;
  if (pageCount > 1) return false;

  return 30_000;
}

export interface WhalePositionsStateInput {
  readonly data: readonly WhalePositionsPageLike[] | undefined;
  readonly isLoading: boolean;
  readonly isFetchingNextPage: boolean;
  readonly isError: boolean;
  readonly hasActiveFilters: boolean;
}

export function selectWhalePositionsState({
  data,
  isLoading,
  isFetchingNextPage,
  isError,
  hasActiveFilters,
}: WhalePositionsStateInput): AsyncState<WhalePosition[]> {
  return toAsyncState({
    isPending: isLoading,
    isFetching: isFetchingNextPage,
    isError,
    data: data === undefined ? undefined : dedupeWhalePositions(data),
    isEmpty: (rows) => rows.length === 0,
    emptyReason: hasActiveFilters ? "no-results" : "first-use",
  });
}
