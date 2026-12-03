import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type {
  WhaleCoinSummary,
  WhaleLiquidationRow,
  WhalePosition,
  WhaleSubjectRank,
} from "@0xsignal/shared";

import { queryKeys } from "@/lib/query-keys";
import { getCoinSummary } from "@/services/api/whales";

import {
  buildLiquidationLadder,
  type AtRiskLine,
  type LiquidationLadder,
} from "../lib/liquidation-ladder";
import { hiddenWhaleCount, moreWhalesLabel, type WhaleRace } from "../lib/whale-race";

const STALE_TIME_MS = 15_000;
const REFETCH_INTERVAL_MS = 30_000;
const CARD_LIMIT = 10;
const LADDER_LINES_PER_SIDE = 6;

/** Two rows of headroom above the six rendered shelves, so coalescing cannot starve a side. */
const LADDER_ROWS_PER_SIDE = 8;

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

/**
 * The S5 ladder consumes position rows, while the wire ladder is the server's
 * per-wallet projection of the same table.
 */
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
    // The header count is the wallet denominator from the aggregate, never the
    // card window or a merged ladder cohort.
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

function emptyView(markPx: number | null): WhaleCoinView {
  return buildWhaleCoinView(emptySummary(markPx));
}

export interface UseWhaleCoinSummaryOptions {
  coin: string;
  address?: string | undefined;
  markPx?: number | null | undefined;
}

interface WhaleCoinSummaryResult extends WhaleCoinView {
  summary: WhaleCoinSummary | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
}

/** @public */
export function useWhaleCoinSummary({
  coin,
  address,
  markPx,
}: UseWhaleCoinSummaryOptions): WhaleCoinSummaryResult {
  const query = useQuery({
    queryKey: queryKeys.whales.coinSummary(coin, markPx, address),
    queryFn: () =>
      getCoinSummary({
        coin,
        markPx,
        perSide: LADDER_ROWS_PER_SIDE,
        address,
      }),
    enabled: coin.trim() !== "",
    staleTime: STALE_TIME_MS,
    refetchInterval: REFETCH_INTERVAL_MS,
    // Keep the snapshot across a mark bucket change, never across a coin or
    // subject change: those would relabel another view's numbers.
    placeholderData: (previousData, previousQuery) => {
      if (previousData === undefined || previousQuery === undefined) return previousData;
      const key = previousQuery.queryKey;
      return key[2] === coin && key[4] === (address ?? null) ? previousData : undefined;
    },
  });

  const view = useMemo(
    () =>
      query.data === undefined
        ? emptyView(markPx ?? null)
        : buildWhaleCoinView(query.data, address),
    [query.data, address, markPx],
  );

  return {
    summary: query.data,
    ...view,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  };
}
