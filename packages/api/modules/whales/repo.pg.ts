import { Effect, Layer } from "effect";
import type {
  WhaleLiquidationRow,
  WhalePosition,
  WhalePositionsQuery,
  WhalePositionSort,
  WhaleSubjectRank,
} from "@0xsignal/shared";
import {
  WHALE_POSITIONS_LIMIT_DEFAULT,
  WHALE_POSITIONS_LIMIT_MAX,
  WHALE_POSITIONS_LIMIT_MIN,
} from "@0xsignal/shared";
import { PostgresConnectionPool } from "@0xsignal/auth";
import {
  WhaleRepo,
  WhaleRepoError,
  type WhaleCoinSummaryData,
  type WhaleCoinSummaryQuery,
  type WhalePositionsPage,
  type WhaleRepoPort,
} from "./repo";

// Postgres caps a statement at 65535 bound parameters; chunking keeps each
// statement well under that while still batching many rows per round trip.
const MAX_ROWS_PER_STATEMENT = 500;

const chunked = <T>(values: readonly T[]): T[][] => {
  const chunks: T[][] = [];
  for (let i = 0; i < values.length; i += MAX_ROWS_PER_STATEMENT) {
    chunks.push(values.slice(i, i + MAX_ROWS_PER_STATEMENT));
  }
  return chunks;
};

const sum = (counts: readonly number[]): number =>
  counts.reduce((total, count) => total + count, 0);

const POSITION_COLUMNS = [
  "user_address",
  "coin",
  "side",
  "size",
  "notional_usd",
  "entry_px",
  "liquidation_px",
  "leverage",
  "leverage_type",
  "margin_usd",
  "unrealized_pnl",
  "unrealized_pnl_pct",
  "funding_fee",
  "mark_price",
  "entry_time",
];
const POSITION_ASSIGNMENTS = [
  ...POSITION_COLUMNS.map((c) => `${c} = EXCLUDED.${c}`),
  "updated_at = now()",
];

const SORT_EXPR: Record<WhalePositionSort, string> = {
  notional: "notional_usd",
  pnl: "unrealized_pnl",
  funding: "COALESCE(funding_fee, 0)",
};

type Pool = NonNullable<import("pg").Pool>;

function pgWhaleRepo(pg: Pool): WhaleRepoPort {
  return {
    upsertPositions: (positions) =>
      Effect.tryPromise({
        try: () =>
          batchedUpsert(
            pg,
            "whale_positions",
            POSITION_COLUMNS,
            "(user_address, coin)",
            POSITION_ASSIGNMENTS,
            positions.map((position) => positionRow(position)),
          ),
        catch: (cause) =>
          new WhaleRepoError({ message: "Failed to upsert whale positions", cause }),
      }),

    deleteClosedPositions: (keys) =>
      Effect.tryPromise({
        try: () => deletePositionKeys(pg, keys),
        catch: (cause) =>
          new WhaleRepoError({ message: "Failed to delete closed whale positions", cause }),
      }),

    queryPositions: (q) =>
      Effect.tryPromise({
        try: () => runPositionsQuery(pg, q),
        catch: (cause) => new WhaleRepoError({ message: "Failed to query whale positions", cause }),
      }),

    queryCoinSummary: (q) =>
      Effect.tryPromise({
        try: () => runCoinSummaryQuery(pg, q),
        catch: (cause) =>
          new WhaleRepoError({ message: "Failed to query whale coin summary", cause }),
      }),

    deletePositionsForAddresses: (addresses) =>
      Effect.tryPromise({
        try: () => deletePositionsForAddresses(pg, addresses),
        catch: (cause) =>
          new WhaleRepoError({ message: "Failed to delete whale positions by address", cause }),
      }),

    pruneStalePositions: (before) =>
      Effect.tryPromise({
        try: () => pruneStalePositions(pg, before),
        catch: (cause) =>
          new WhaleRepoError({ message: "Failed to prune stale whale positions", cause }),
      }),
  };
}

async function deletePositionsForAddresses(
  pg: Pool,
  addresses: readonly string[],
): Promise<number> {
  const counts = await Promise.all(
    chunked(addresses).map(async (chunk) => {
      const result = await pg.query("DELETE FROM whale_positions WHERE user_address = ANY($1)", [
        chunk,
      ]);
      return result.rowCount ?? 0;
    }),
  );
  return sum(counts);
}

async function pruneStalePositions(pg: Pool, before: Date): Promise<number> {
  const result = await pg.query("DELETE FROM whale_positions WHERE updated_at < $1", [before]);
  return result.rowCount ?? 0;
}

function positionRow(p: WhalePosition): readonly unknown[] {
  return [
    p.userAddress,
    p.coin,
    p.side,
    p.size,
    p.notionalUsd,
    p.entryPx,
    p.liquidationPx ?? null,
    p.leverage ?? null,
    p.leverageType ?? null,
    p.marginUsd ?? null,
    p.unrealizedPnl,
    p.unrealizedPnlPct,
    p.fundingFee ?? null,
    p.markPrice ?? null,
    p.entryTime,
  ];
}

async function deletePositionKeys(
  pg: Pool,
  keys: readonly { readonly userAddress: string; readonly coin: string }[],
): Promise<number> {
  const counts = await Promise.all(
    chunked(keys).map(async (chunk) => {
      const params: unknown[] = [];
      const tuples = chunk.map(
        (key) => `(${bindParam(params, key.userAddress)}, ${bindParam(params, key.coin)})`,
      );
      const sql = `DELETE FROM whale_positions WHERE (user_address, coin) IN (${tuples.join(", ")})`;
      const result = await pg.query(sql, params);
      return result.rowCount ?? 0;
    }),
  );
  return sum(counts);
}

async function runPositionsQuery(pg: Pool, q: WhalePositionsQuery): Promise<WhalePositionsPage> {
  const params: unknown[] = [];
  const bind = (value: unknown): string => bindParam(params, value);
  const conditions = positionFilterConditions(q, params);

  const sort = q.sort ?? "notional";
  const sortExpr = SORT_EXPR[sort];
  const decoded = q.cursor === undefined ? null : decodeCursor(q.cursor);
  if (decoded !== null) {
    const [sortValue, userAddress, coin] = decoded;
    conditions.push(
      `(${sortExpr}, user_address, coin) < (${bind(sortValue)}, ${bind(userAddress)}, ${bind(coin)})`,
    );
  }

  const limit = Math.min(
    Math.max(q.limit ?? WHALE_POSITIONS_LIMIT_DEFAULT, WHALE_POSITIONS_LIMIT_MIN),
    WHALE_POSITIONS_LIMIT_MAX,
  );
  const where = conditions.length > 0 ? ` WHERE ${conditions.join(" AND ")}` : "";
  const sql =
    `SELECT * FROM whale_positions${where}` +
    ` ORDER BY ${sortExpr} DESC, user_address ASC, coin ASC LIMIT ${bind(limit + 1)}`;

  const result = await pg.query<WhalePositionRow>(sql, params);
  const rows = result.rows;
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const nextCursor =
    rows.length > limit && last !== undefined
      ? encodeCursor(positionSortValue(last, sort), last.user_address, last.coin)
      : null;

  return { positions: page.map((row) => mapPositionRow(row)), nextCursor };
}

function positionFilterConditions(q: WhalePositionsQuery, params: unknown[]): string[] {
  const conditions: string[] = [];
  const bind = (value: unknown): string => bindParam(params, value);

  if (q.symbol !== undefined) conditions.push(`coin = ${bind(q.symbol)}`);
  if (q.side !== undefined) conditions.push(`side = ${bind(q.side)}`);
  if (q.pnlMin !== undefined) conditions.push(`unrealized_pnl >= ${bind(q.pnlMin)}`);
  if (q.pnlMax !== undefined) conditions.push(`unrealized_pnl <= ${bind(q.pnlMax)}`);
  if (q.fundingMin !== undefined) conditions.push(`funding_fee >= ${bind(q.fundingMin)}`);

  return conditions;
}

const COIN_TOTALS_SQL = `
WITH coin_rows AS (
  SELECT coin, user_address, side, notional_usd, liquidation_px, mark_price, updated_at
  FROM whale_positions
  WHERE coin = $1
),
totals AS (
  SELECT
    MAX(coin) AS coin,
    COUNT(*)::int AS positions,
    COUNT(DISTINCT user_address)::int AS wallets,
    COUNT(*) FILTER (WHERE side = 'buy')::int AS long_positions,
    COUNT(DISTINCT user_address) FILTER (WHERE side = 'buy')::int AS long_wallets,
    COALESCE(SUM(notional_usd) FILTER (WHERE side = 'buy'), 0)::numeric AS long_notional_usd,
    COUNT(*) FILTER (WHERE side = 'sell')::int AS short_positions,
    COUNT(DISTINCT user_address) FILTER (WHERE side = 'sell')::int AS short_wallets,
    COALESCE(SUM(notional_usd) FILTER (WHERE side = 'sell'), 0)::numeric AS short_notional_usd,
    COUNT(*) FILTER (WHERE liquidation_px IS NULL)::int AS missing_liquidation_px
  FROM coin_rows
),
fallback AS (
  SELECT mark_price
  FROM coin_rows
  WHERE mark_price IS NOT NULL
  ORDER BY updated_at DESC NULLS LAST, user_address ASC, coin ASC
  LIMIT 1
),
side_wallets AS (
  SELECT side, user_address, SUM(notional_usd)::numeric AS notional_usd
  FROM coin_rows
  GROUP BY side, user_address
),
ranked AS (
  SELECT
    side,
    user_address,
    notional_usd,
    (ROW_NUMBER() OVER (
      PARTITION BY side
      ORDER BY notional_usd DESC, user_address ASC
    ))::int AS rank,
    (COUNT(*) OVER (PARTITION BY side))::int AS wallet_count,
    (SUM(notional_usd) OVER (PARTITION BY side))::numeric AS side_notional_usd
  FROM side_wallets
),
subject_row AS (
  -- One subject per address: larger side notional wins; ties choose long (buy).
  SELECT *
  FROM ranked
  WHERE user_address = $2
  ORDER BY notional_usd DESC, side ASC, user_address ASC
  LIMIT 1
)
SELECT
  t.coin,
  t.positions,
  t.wallets,
  t.long_positions,
  t.long_wallets,
  t.long_notional_usd,
  t.short_positions,
  t.short_wallets,
  t.short_notional_usd,
  t.missing_liquidation_px,
  (SELECT mark_price FROM fallback) AS fallback_mark_price,
  s.rank AS subject_rank,
  s.side AS subject_side,
  s.wallet_count AS subject_wallet_count,
  s.notional_usd AS subject_notional_usd,
  s.side_notional_usd AS subject_side_notional_usd
FROM totals t
LEFT JOIN subject_row s ON TRUE
`;

const COIN_LADDER_SQL = `
WITH eligible AS (
  SELECT
    user_address,
    side,
    liquidation_px,
    entry_px,
    notional_usd,
    CASE WHEN side = 'buy' THEN 'long' ELSE 'short' END AS ladder_side,
    CASE
      WHEN $3::boolean THEN
        ABS(liquidation_px - $2::numeric) / NULLIF($2::numeric, 0) * 100
      ELSE NULL
    END AS distance_pct
  FROM whale_positions
  WHERE coin = $1
    AND liquidation_px IS NOT NULL
    AND (
      $2::numeric IS NULL
      OR (side = 'buy' AND liquidation_px < $2::numeric)
      OR (side = 'sell' AND liquidation_px > $2::numeric)
    )
),
ranked AS (
  SELECT
    user_address,
    ladder_side,
    liquidation_px,
    entry_px,
    notional_usd,
    distance_pct,
    (ROW_NUMBER() OVER (
      PARTITION BY ladder_side
      ORDER BY
        CASE
          WHEN $2::numeric IS NULL THEN liquidation_px
          ELSE ABS(liquidation_px - $2::numeric)
        END ASC,
        liquidation_px ASC,
        user_address ASC
    ))::int AS rn,
    (COUNT(*) OVER (PARTITION BY ladder_side))::int AS eligible_count
  FROM eligible
)
SELECT
  user_address,
  ladder_side,
  liquidation_px,
  entry_px,
  notional_usd,
  distance_pct,
  eligible_count
FROM ranked
WHERE rn <= $4
ORDER BY ladder_side ASC, rn ASC
`;

const COIN_TOP_POSITIONS_SQL = `
SELECT *
FROM whale_positions
WHERE coin = $1
ORDER BY notional_usd DESC, user_address ASC, coin ASC
LIMIT 10
`;

interface CoinTotalsRow {
  coin: string | null;
  positions: number;
  wallets: number;
  long_positions: number;
  long_wallets: number;
  long_notional_usd: string | number;
  short_positions: number;
  short_wallets: number;
  short_notional_usd: string | number;
  missing_liquidation_px: number;
  fallback_mark_price: string | number | null;
  subject_rank: number | null;
  subject_side: string | null;
  subject_wallet_count: number | null;
  subject_notional_usd: string | number | null;
  subject_side_notional_usd: string | number | null;
}

interface CoinLadderRow {
  user_address: string;
  ladder_side: "long" | "short";
  liquidation_px: string | number;
  entry_px: string | number | null;
  notional_usd: string | number;
  distance_pct: string | number | null;
  eligible_count: number;
}

// The SQL already limits to one subject row; this keeps the mapping deterministic
// if more than one ever arrives: larger side notional, then long before short.
function selectCoinTotalsRow(rows: readonly CoinTotalsRow[]): CoinTotalsRow | undefined {
  let selected: CoinTotalsRow | undefined;
  for (const row of rows) {
    if (selected === undefined || preferSubjectRow(row, selected)) selected = row;
  }
  return selected;
}

function preferSubjectRow(candidate: CoinTotalsRow, current: CoinTotalsRow): boolean {
  const candidateHasSubject = candidate.subject_rank !== null;
  const currentHasSubject = current.subject_rank !== null;
  if (candidateHasSubject !== currentHasSubject) return candidateHasSubject;
  if (!candidateHasSubject) return false;

  const candidateNotional = toNumber(candidate.subject_notional_usd ?? 0);
  const currentNotional = toNumber(current.subject_notional_usd ?? 0);
  if (candidateNotional !== currentNotional) return candidateNotional > currentNotional;

  const candidateLong = candidate.subject_side === "buy";
  const currentLong = current.subject_side === "buy";
  if (candidateLong !== currentLong) return candidateLong;
  return (candidate.subject_rank ?? 0) < (current.subject_rank ?? 0);
}

// Without a client mark, the newest stored mark is only a reference: it orders
// and filters the ladder while distancePct stays null; markPx is never echoed.
async function runCoinSummaryQuery(
  pg: Pool,
  q: WhaleCoinSummaryQuery,
): Promise<WhaleCoinSummaryData> {
  const [totalsResult, topResult] = await Promise.all([
    pg.query<CoinTotalsRow>(COIN_TOTALS_SQL, [q.coin, q.address ?? null]),
    pg.query<WhalePositionRow>(COIN_TOP_POSITIONS_SQL, [q.coin]),
  ]);
  const totals = selectCoinTotalsRow(totalsResult.rows);
  if (totals === undefined) {
    throw new Error("Whale coin summary aggregate returned no row");
  }

  const fallbackMark = toOptionalNumber(totals.fallback_mark_price);
  const fallbackAnchor = fallbackMark !== undefined && fallbackMark > 0 ? fallbackMark : null;
  const anchor = q.markPx ?? fallbackAnchor;
  const ladderResult = await pg.query<CoinLadderRow>(COIN_LADDER_SQL, [
    q.coin,
    anchor,
    q.markPx !== undefined,
    q.perSide,
  ]);

  return mapCoinSummary(q, totals, ladderResult.rows, topResult.rows);
}

function mapCoinSummary(
  q: WhaleCoinSummaryQuery,
  totals: CoinTotalsRow,
  ladderRows: readonly CoinLadderRow[],
  topRows: readonly WhalePositionRow[],
): WhaleCoinSummaryData {
  const ladders: { long: WhaleLiquidationRow[]; short: WhaleLiquidationRow[] } = {
    long: [],
    short: [],
  };
  const ladderTruncated = { long: false, short: false };

  for (const row of ladderRows) {
    ladders[row.ladder_side].push({
      userAddress: row.user_address,
      side: row.ladder_side,
      liquidationPx: toNumber(row.liquidation_px),
      entryPx: toOptionalNumber(row.entry_px) ?? null,
      notionalUsd: toNumber(row.notional_usd),
      distancePct: toOptionalNumber(row.distance_pct) ?? null,
    });
    if (row.eligible_count > q.perSide) ladderTruncated[row.ladder_side] = true;
  }

  return {
    coin: totals.coin ?? q.coin,
    markPx: q.markPx ?? null,
    totals: {
      wallets: totals.wallets,
      positions: totals.positions,
      long: {
        wallets: totals.long_wallets,
        positions: totals.long_positions,
        notionalUsd: toNumber(totals.long_notional_usd),
      },
      short: {
        wallets: totals.short_wallets,
        positions: totals.short_positions,
        notionalUsd: toNumber(totals.short_notional_usd),
      },
      missingLiquidationPx: totals.missing_liquidation_px,
    },
    ladderTruncated,
    ladders,
    topPositions: topRows.map((row) => mapPositionRow(row)),
    subject: mapSubject(totals),
  };
}

function mapSubject(totals: CoinTotalsRow): WhaleSubjectRank | null {
  if (totals.subject_rank === null) return null;
  const notionalUsd = toNumber(totals.subject_notional_usd ?? 0);
  const sideNotionalUsd = toNumber(totals.subject_side_notional_usd ?? 0);
  return {
    rank: totals.subject_rank,
    side: totals.subject_side === "buy" ? "long" : "short",
    walletCount: totals.subject_wallet_count ?? 0,
    notionalUsd,
    sharePct: sideNotionalUsd > 0 ? (notionalUsd / sideNotionalUsd) * 100 : 0,
  };
}

async function batchedUpsert(
  pg: Pool,
  table: string,
  columns: readonly string[],
  conflictTarget: string,
  assignments: readonly string[],
  rows: readonly (readonly unknown[])[],
): Promise<number> {
  const counts = await Promise.all(
    chunked(rows).map(async (chunk) => {
      const params: unknown[] = [];
      const tuples = chunk.map(
        (row) => `(${row.map((value) => bindParam(params, value)).join(", ")})`,
      );
      const sql =
        `INSERT INTO ${table} (${columns.join(", ")})\n` +
        `VALUES ${tuples.join(", ")}\n` +
        `ON CONFLICT ${conflictTarget} DO UPDATE SET ${assignments.join(", ")}`;

      await pg.query(sql, params);
      return chunk.length;
    }),
  );
  return sum(counts);
}

function bindParam(params: unknown[], value: unknown): string {
  params.push(value);
  return `$${params.length}`;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

// pg returns numeric/decimal columns as strings; coerce before they reach the domain model.
function toNumber(value: string | number): number {
  return typeof value === "number" ? value : Number(value);
}

function toOptionalNumber(value: string | number | null): number | undefined {
  const n = value == null ? Number.NaN : toNumber(value);
  return Number.isNaN(n) ? undefined : n;
}

function toLeverageType(value: string | null): "cross" | "isolated" | undefined {
  return value === "cross" || value === "isolated" ? value : undefined;
}

interface WhalePositionRow {
  [column: string]: unknown;
  user_address: string;
  coin: string;
  side: WhalePosition["side"];
  size: string | number;
  notional_usd: string | number;
  entry_px: string;
  liquidation_px: string | null;
  leverage: string | number | null;
  leverage_type: string | null;
  margin_usd: string | number | null;
  unrealized_pnl: string | number;
  unrealized_pnl_pct: string | number;
  funding_fee: string | number | null;
  mark_price: string | null;
  entry_time: Date | string;
}

function mapPositionRow(row: WhalePositionRow): WhalePosition {
  return {
    userAddress: row.user_address,
    coin: row.coin,
    side: row.side,
    size: toNumber(row.size),
    notionalUsd: toNumber(row.notional_usd),
    entryPx: row.entry_px,
    liquidationPx: row.liquidation_px ?? undefined,
    leverage: toOptionalNumber(row.leverage),
    leverageType: toLeverageType(row.leverage_type),
    marginUsd: toOptionalNumber(row.margin_usd),
    unrealizedPnl: toNumber(row.unrealized_pnl),
    unrealizedPnlPct: toNumber(row.unrealized_pnl_pct),
    fundingFee: toOptionalNumber(row.funding_fee),
    markPrice: row.mark_price ?? undefined,
    entryTime: toIsoString(row.entry_time),
  };
}

function positionSortValue(row: WhalePositionRow, sort: WhalePositionSort): number {
  const value =
    sort === "pnl"
      ? row.unrealized_pnl
      : sort === "funding"
        ? (row.funding_fee ?? 0)
        : row.notional_usd;
  return toNumber(value);
}

function encodeCursor(sortValue: number, userAddress: string, coin: string): string {
  return Buffer.from(JSON.stringify([sortValue, userAddress, coin]), "utf8").toString("base64url");
}

function decodeCursor(cursor: string): [number, string, string] | null {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (
      Array.isArray(parsed) &&
      parsed.length === 3 &&
      typeof parsed[0] === "number" &&
      typeof parsed[1] === "string" &&
      typeof parsed[2] === "string"
    ) {
      return [parsed[0], parsed[1], parsed[2]];
    }
    return null;
  } catch {
    return null;
  }
}

export const WhaleRepoLayer: Layer.Layer<WhaleRepo, never, PostgresConnectionPool> = Layer.effect(
  WhaleRepo,
  Effect.gen(function* () {
    const pg = yield* PostgresConnectionPool;

    if (pg === null) {
      return yield* Effect.die(
        new Error("PostgresConnectionPool required but was null — provide a proper pool"),
      );
    }

    return pgWhaleRepo(pg);
  }),
);
