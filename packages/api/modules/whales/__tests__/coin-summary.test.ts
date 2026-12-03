import { beforeEach, describe, expect, it, vi } from "vitest";
import { type Context, Effect, Layer } from "effect";
import type { Pool } from "pg";
import { PostgresConnectionPool } from "@0xsignal/auth";
import { WhaleRepo, type WhaleCoinSummaryData, type WhaleCoinSummaryQuery } from "../repo";
import { WhaleRepoLayer } from "../repo.pg";
import { parseWhaleCoinSummaryQuery } from "../query";
import { WhaleService } from "../index";
import { MarketDataService } from "../../market-data";
import { HealthService } from "../../health";
import { UserDataService } from "../../user-data";
import { handleRequest } from "../../../app";
import { TestRouteEnvLayer } from "../../../app/__tests__/route-test-layer";

type QueryCall = { readonly sql: string; readonly params: readonly unknown[] };

type PoolResponses = {
  readonly totals: Record<string, unknown> | readonly Record<string, unknown>[];
  readonly ladder: readonly Record<string, unknown>[];
  readonly top: readonly Record<string, unknown>[];
};

const runRepo = async (q: WhaleCoinSummaryQuery, responses: PoolResponses) => {
  const calls: QueryCall[] = [];
  const pool = {
    query: (sql: string, params: readonly unknown[] = []) => {
      calls.push({ sql, params });
      if (sql.includes("WITH coin_rows")) {
        const rows = Array.isArray(responses.totals) ? responses.totals : [responses.totals];
        return Promise.resolve({ rows });
      }
      if (sql.includes("WITH eligible")) return Promise.resolve({ rows: responses.ladder });
      return Promise.resolve({ rows: responses.top });
    },
  };

  const result = await Effect.runPromise(
    Effect.gen(function* () {
      const repo = yield* WhaleRepo;
      return yield* repo.queryCoinSummary(q);
    }).pipe(
      Effect.provide(WhaleRepoLayer),
      Effect.provide(Layer.succeed(PostgresConnectionPool, pool as unknown as Pool)),
    ),
  );
  return { result, calls };
};

const baseTotals = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  coin: "BTC",
  positions: 300,
  wallets: 260,
  long_positions: 180,
  long_wallets: 160,
  long_notional_usd: "1000000",
  short_positions: 120,
  short_wallets: 100,
  short_notional_usd: "500000",
  missing_liquidation_px: 4,
  fallback_mark_price: "100",
  subject_rank: null,
  subject_side: null,
  subject_wallet_count: null,
  subject_notional_usd: null,
  subject_side_notional_usd: null,
  ...overrides,
});

const ladderRow = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  user_address: "0xa",
  ladder_side: "long",
  liquidation_px: "90",
  entry_px: "95",
  notional_usd: "1000",
  distance_pct: "10",
  eligible_count: 1,
  ...overrides,
});

const topRow = (index: number): Record<string, unknown> => ({
  user_address: `0x${String(index).padStart(2, "0")}`,
  coin: "BTC",
  side: "buy",
  size: "1",
  notional_usd: String(10_000 - index),
  entry_px: "100",
  liquidation_px: "90",
  leverage: 10,
  leverage_type: "cross",
  margin_usd: "1000",
  unrealized_pnl: "10",
  unrealized_pnl_pct: "1",
  funding_fee: "0",
  mark_price: "100",
  entry_time: "2026-01-01T00:00:00.000Z",
});

const topRows = Array.from({ length: 10 }, (_, index) => topRow(index));

describe("whale coin summary repo", () => {
  it("reports full-table totals independent of the positions page cap", async () => {
    const { result, calls } = await runRepo(
      { coin: "BTC", perSide: 8 },
      { totals: baseTotals(), ladder: [], top: topRows },
    );

    expect(result.totals).toMatchObject({
      wallets: 260,
      positions: 300,
      missingLiquidationPx: 4,
    });
    expect(result.totals.long).toEqual({
      wallets: 160,
      positions: 180,
      notionalUsd: 1_000_000,
    });
    expect(result.totals.short).toEqual({
      wallets: 100,
      positions: 120,
      notionalUsd: 500_000,
    });
    expect(result.topPositions).toHaveLength(10);

    const totalsCall = calls.find((call) => call.sql.includes("WITH coin_rows"));
    expect(totalsCall?.sql).toContain("COUNT(DISTINCT user_address)");
    expect(totalsCall?.sql).not.toMatch(/LIMIT (?:200|201)/);
  });

  it("counts missing liquidation prices while excluding null and wrong-side rows", async () => {
    const ladder = [
      ladderRow({ user_address: "0xlong", ladder_side: "long", liquidation_px: "90" }),
      ladderRow({ user_address: "0xshort", ladder_side: "short", liquidation_px: "110" }),
    ];
    const { result, calls } = await runRepo(
      { coin: "BTC", markPx: 100, perSide: 8 },
      { totals: baseTotals({ missing_liquidation_px: 7 }), ladder, top: topRows },
    );

    expect(result.totals.missingLiquidationPx).toBe(7);
    expect(result.ladders.long.map((row) => row.userAddress)).toEqual(["0xlong"]);
    expect(result.ladders.short.map((row) => row.userAddress)).toEqual(["0xshort"]);

    const totalsCall = calls.find((call) => call.sql.includes("WITH coin_rows"));
    expect(totalsCall?.sql).toContain("COUNT(*) FILTER (WHERE liquidation_px IS NULL)");

    const ladderCall = calls.find((call) => call.sql.includes("WITH eligible"));
    expect(ladderCall?.sql).toContain("liquidation_px IS NOT NULL");
    expect(ladderCall?.sql).toContain("side = 'buy' AND liquidation_px < $2");
    expect(ladderCall?.sql).toContain("side = 'sell' AND liquidation_px > $2");
  });

  it("orders each ladder by proximity and flags per-side truncation", async () => {
    const ladder = [
      ladderRow({
        user_address: "0xa",
        liquidation_px: "90",
        distance_pct: "10",
        eligible_count: 3,
      }),
      ladderRow({
        user_address: "0xb",
        liquidation_px: "95",
        distance_pct: "5",
        eligible_count: 3,
      }),
      ladderRow({
        user_address: "0xc",
        ladder_side: "short",
        liquidation_px: "105",
        distance_pct: "5",
        eligible_count: 2,
      }),
    ];
    const { result, calls } = await runRepo(
      { coin: "BTC", markPx: 100, perSide: 2 },
      { totals: baseTotals(), ladder, top: topRows },
    );

    expect(result.ladders.long.map((row) => row.liquidationPx)).toEqual([90, 95]);
    expect(result.ladders.long.map((row) => row.distancePct)).toEqual([10, 5]);
    expect(result.ladderTruncated).toEqual({ long: true, short: false });

    const ladderCall = calls.find((call) => call.sql.includes("WITH eligible"));
    expect(ladderCall?.params).toEqual(["BTC", 100, true, 2]);
    expect(ladderCall?.sql).toContain("ROW_NUMBER() OVER");
    expect(ladderCall?.sql).toContain("ABS(liquidation_px - $2");
  });

  it("returns the top ten positions by notional", async () => {
    const { result, calls } = await runRepo(
      { coin: "BTC", perSide: 8 },
      { totals: baseTotals(), ladder: [], top: topRows },
    );

    expect(result.topPositions).toHaveLength(10);
    expect(result.topPositions[0]?.notionalUsd).toBe(10_000);
    expect(result.topPositions[9]?.notionalUsd).toBe(9_991);

    const topCall = calls.find((call) => call.sql.includes("LIMIT 10"));
    expect(topCall?.sql).toContain("ORDER BY notional_usd DESC");
  });

  it("ranks the subject against side notional and computes share", async () => {
    const { result, calls } = await runRepo(
      { coin: "BTC", perSide: 8, address: "0xsubject" },
      {
        totals: baseTotals({
          subject_rank: 2,
          subject_side: "buy",
          subject_wallet_count: 160,
          subject_notional_usd: "300000",
          subject_side_notional_usd: "1000000",
        }),
        ladder: [],
        top: topRows,
      },
    );

    expect(result.subject).toEqual({
      rank: 2,
      side: "long",
      walletCount: 160,
      notionalUsd: 300_000,
      sharePct: 30,
    });

    const totalsCall = calls.find((call) => call.sql.includes("WITH coin_rows"));
    expect(totalsCall?.params).toEqual(["BTC", "0xsubject"]);
    expect(totalsCall?.sql).toContain("PARTITION BY side");
    expect(totalsCall?.sql).toContain("COUNT(*) OVER (PARTITION BY side)");
  });

  it("chooses the larger-notional side when the subject has positions on both sides", async () => {
    const longSide = baseTotals({
      subject_rank: 1,
      subject_side: "buy",
      subject_wallet_count: 160,
      subject_notional_usd: "300000",
      subject_side_notional_usd: "1000000",
    });
    const shortSide = baseTotals({
      subject_rank: 2,
      subject_side: "sell",
      subject_wallet_count: 100,
      subject_notional_usd: "500000",
      subject_side_notional_usd: "500000",
    });

    const { result, calls } = await runRepo(
      { coin: "BTC", perSide: 8, address: "0xsubject" },
      { totals: [longSide, shortSide], ladder: [], top: topRows },
    );

    expect(result.subject).toEqual({
      rank: 2,
      side: "short",
      walletCount: 100,
      notionalUsd: 500_000,
      sharePct: 100,
    });

    const totalsCall = calls.find((call) => call.sql.includes("WITH coin_rows"));
    expect(totalsCall?.sql).toContain("ORDER BY notional_usd DESC, side ASC");
    expect(totalsCall?.sql).toContain("LIMIT 1");
  });

  it("breaks an equal-notional two-sided subject toward long", async () => {
    const shortSide = baseTotals({
      subject_rank: 2,
      subject_side: "sell",
      subject_wallet_count: 100,
      subject_notional_usd: "500000",
      subject_side_notional_usd: "500000",
    });
    const longSide = baseTotals({
      subject_rank: 1,
      subject_side: "buy",
      subject_wallet_count: 160,
      subject_notional_usd: "500000",
      subject_side_notional_usd: "1000000",
    });

    const { result } = await runRepo(
      { coin: "BTC", perSide: 8, address: "0xsubject" },
      { totals: [shortSide, longSide], ladder: [], top: topRows },
    );

    expect(result.subject).toEqual({
      rank: 1,
      side: "long",
      walletCount: 160,
      notionalUsd: 500_000,
      sharePct: 50,
    });
  });

  it("uses the latest stored mark as a fallback anchor without echoing it as markPx", async () => {
    const { result, calls } = await runRepo(
      { coin: "BTC", perSide: 8 },
      {
        totals: baseTotals({ fallback_mark_price: "123.5" }),
        ladder: [ladderRow({ distance_pct: null })],
        top: topRows,
      },
    );

    expect(result.markPx).toBeNull();
    expect(result.ladders.long[0]?.distancePct).toBeNull();

    const totalsCall = calls.find((call) => call.sql.includes("WITH coin_rows"));
    expect(totalsCall?.sql).toContain("ORDER BY updated_at DESC NULLS LAST");

    const ladderCall = calls.find((call) => call.sql.includes("WITH eligible"));
    expect(ladderCall?.params).toEqual(["BTC", 123.5, false, 8]);
  });

  it("orders deterministically and nulls distance when no anchor exists", async () => {
    const ladder = [
      ladderRow({ user_address: "0xa", liquidation_px: "80", distance_pct: null }),
      ladderRow({ user_address: "0xb", liquidation_px: "90", distance_pct: null }),
    ];
    const { result, calls } = await runRepo(
      { coin: "BTC", perSide: 8 },
      {
        totals: baseTotals({ fallback_mark_price: null }),
        ladder,
        top: topRows,
      },
    );

    expect(result.markPx).toBeNull();
    expect(result.ladders.long.map((row) => row.liquidationPx)).toEqual([80, 90]);
    expect(result.ladders.long.every((row) => row.distancePct === null)).toBe(true);

    const ladderCall = calls.find((call) => call.sql.includes("WITH eligible"));
    expect(ladderCall?.params).toEqual(["BTC", null, false, 8]);
    expect(ladderCall?.sql).toContain("WHEN $2::numeric IS NULL THEN liquidation_px");
  });

  it("returns a null subject when the address is absent or unknown", async () => {
    const absent = await runRepo(
      { coin: "BTC", perSide: 8 },
      { totals: baseTotals(), ladder: [], top: topRows },
    );
    const unknown = await runRepo(
      { coin: "BTC", perSide: 8, address: "0xmissing" },
      { totals: baseTotals(), ladder: [], top: topRows },
    );

    expect(absent.result.subject).toBeNull();
    expect(unknown.result.subject).toBeNull();
  });
});

const parse = (search: string) =>
  Effect.runPromise(parseWhaleCoinSummaryQuery(new URLSearchParams(search)));

const parseError = (search: string) =>
  Effect.runPromise(parseWhaleCoinSummaryQuery(new URLSearchParams(search)).pipe(Effect.flip));

describe("parseWhaleCoinSummaryQuery", () => {
  it("parses the query and defaults perSide", async () => {
    await expect(parse("coin=%20BTC%20&markPx=65000&address=0xabc")).resolves.toEqual({
      coin: "BTC",
      markPx: 65000,
      address: "0xabc",
      perSide: 8,
    });
  });

  it.each([
    ["perSide=99", 25],
    ["perSide=1", 1],
    ["perSide=8", 8],
  ])("clamps %s", async (search, expected) => {
    await expect(parse(`coin=BTC&${search}`)).resolves.toMatchObject({ perSide: expected });
  });

  it.each([
    ["", "coin"],
    ["coin=BTC&perSide=0", "perSide"],
    ["coin=BTC&perSide=1.5", "perSide"],
    ["coin=BTC&markPx=0", "markPx"],
    ["coin=BTC&markPx=nope", "markPx"],
  ])("rejects %s with a 400 naming %s", async (search, field) => {
    const error = await parseError(search);

    expect(error.status).toBe(400);
    expect(error.message).toContain(field);
  });
});

const mockQueryCoinSummary =
  vi.fn<Context.Service.Shape<typeof WhaleService>["queryCoinSummary"]>();

const TestWhaleLayer = Layer.mock(WhaleService, { queryCoinSummary: mockQueryCoinSummary });
const TestMarketDataLayer = Layer.mock(MarketDataService, {});
const TestHealthLayer = Layer.mock(HealthService, {});
const TestUserDataLayer = Layer.mock(UserDataService, {});

const baseLayers = Layer.mergeAll(
  TestMarketDataLayer,
  TestHealthLayer,
  TestUserDataLayer,
  TestRouteEnvLayer,
);

const runRequest = (path: string) =>
  Effect.runPromise(
    handleRequest(new Request(`http://localhost${path}`)).pipe(
      Effect.provide(Layer.mergeAll(baseLayers, TestWhaleLayer)),
    ),
  );

const sampleSummary: WhaleCoinSummaryData = {
  coin: "BTC",
  markPx: 100,
  totals: {
    wallets: 2,
    positions: 2,
    long: { wallets: 1, positions: 1, notionalUsd: 1_000 },
    short: { wallets: 1, positions: 1, notionalUsd: 500 },
    missingLiquidationPx: 0,
  },
  ladderTruncated: { long: false, short: false },
  ladders: {
    long: [
      {
        userAddress: "0xa",
        side: "long",
        liquidationPx: 90,
        entryPx: 95,
        notionalUsd: 1_000,
        distancePct: 10,
      },
    ],
    short: [],
  },
  topPositions: [],
  subject: null,
};

describe("GET /api/whales/coin-summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockQueryCoinSummary.mockReturnValue(Effect.succeed(sampleSummary));
  });

  it("returns the summary with the cache header", async () => {
    const response = await runRequest(
      "/api/whales/coin-summary?coin=BTC&markPx=100&perSide=2&address=0xabc",
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=10, stale-while-revalidate=20",
    );
    await expect(response.json()).resolves.toEqual({
      data: { ...sampleSummary, fetchedAt: expect.any(String) },
    });
    expect(mockQueryCoinSummary).toHaveBeenCalledWith({
      coin: "BTC",
      markPx: 100,
      perSide: 2,
      address: "0xabc",
    });
  });

  it.each([
    "/api/whales/coin-summary",
    "/api/whales/coin-summary?coin=BTC&perSide=0",
    "/api/whales/coin-summary?coin=BTC&markPx=nope",
  ])("returns 400 for %s", async (path) => {
    const response = await runRequest(path);

    expect(response.status).toBe(400);
    expect(mockQueryCoinSummary).not.toHaveBeenCalled();
  });
});
