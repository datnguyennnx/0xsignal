import { Cache, Clock, Duration, Effect, Match, Ref, Result, Schedule } from "effect";
import {
  candleCountForRange,
  normalizeCandles,
  parseHlRawCandles,
  toHlInterval,
} from "./normalizer";
import { normalizeSymbol, parseSymbol } from "./symbol";
import { HyperliquidClient } from "./hyperliquid-client";
import { HyperliquidError, TickerSnapshotError, toHyperliquidError } from "./errors";
import {
  acquireCandleSnapshot,
  acquireInfo,
  acquireUnlistedInfo,
  CANDLE_ADMISSION_MAX_WAIT_MS,
  HyperliquidRateLimiter,
  type AcquireOptions,
  type RateLimitBudgetExhaustedError,
} from "../rate-limit";
import { INFO_WEIGHTS, UNLISTED_INFO_WEIGHT, candleSnapshotWeight } from "../weights";
import { HyperliquidProvider } from "./types";
import type {
  Candle,
  HyperliquidAggregatedAsset,
  HyperliquidInfoClient,
  TickerPayload,
  TickerSnapshot,
  OrderBookPayload,
} from "./types";
import type { PerpAnnotationInfoResponse } from "@0xsignal/sdk-hyperliquid/info";
import {
  getTickerSnapshot,
  getTickerSnapshotByCacheKey,
  getAggregatedMarketsSnapshot,
  tickerSnapshotCacheKey,
  toHyperliquidInfoClient,
} from "./mapping";
import { mapTickerFromSnapshot, resolveInternalSymbol, isPerpSymbol } from "./ticker-snapshot";
import type { MarketTimeframe } from "../../../modules/market-data";

import { withDedup } from "./request-dedup";
import { guardWithLeaderLock, MARKETS_REFRESH_LOCK_KEY } from "../../../platform/db/leader-lock";

const REFRESH_INTERVAL_MS = 24_000;
const REFRESH_RATE_LIMIT_BASE_MS = 24_000;
const REFRESH_RATE_LIMIT_MAX_MS = 300_000;
const REFRESH_ERROR_BASE_MS = 5_000;
const REFRESH_ERROR_MAX_MS = 60_000;
/** REST metadata may be served stale while the refresh fibre recovers. */
const AGGREGATED_MARKETS_MAX_STALE_MS = 10 * 60_000;

/** One upstream snapshot per burst, shared by the refresh fibre and request fills. */
const AGGREGATED_SNAPSHOT_DEDUP_KEY = "aggregated:snapshot";

/**
 * Ticker snapshots are REST pictures, not the live feed: prices arrive on the
 * WS `allMids` stream, so this only has to collapse a widget burst on mount.
 * A read that must not observe a pre-mutation book passes `{ fresh: true }`.
 */
const TICKER_SNAPSHOT_TTL_MS = 5_000;

/**
 * Keyed by upstream request set (all dexes, or one dex), so real cardinality is
 * the dex count plus one. The bound keeps arbitrary symbol prefixes from
 * growing the cache without limit.
 */
const TICKER_SNAPSHOT_CACHE_CAPACITY = 64;

type TickerSnapshotReadOptions = {
  readonly fresh?: boolean | undefined;
};

export const makeTickerSnapshotCache = (
  info: HyperliquidInfoClient,
  limits: {
    readonly capacity?: number | undefined;
    readonly timeToLive?: Duration.Input | undefined;
  } = {},
): Effect.Effect<
  Cache.Cache<string, TickerSnapshot, HyperliquidError>,
  never,
  HyperliquidRateLimiter
> =>
  Cache.make({
    capacity: limits.capacity ?? TICKER_SNAPSHOT_CACHE_CAPACITY,
    timeToLive: limits.timeToLive ?? Duration.millis(TICKER_SNAPSHOT_TTL_MS),
    lookup: (key: string) => getTickerSnapshotByCacheKey(info, key),
  });

export const readTickerSnapshot = (
  cache: Cache.Cache<string, TickerSnapshot, HyperliquidError>,
  symbol?: string,
  options?: TickerSnapshotReadOptions,
): Effect.Effect<TickerSnapshot, HyperliquidError> =>
  Effect.gen(function* () {
    const key = tickerSnapshotCacheKey(symbol);
    if (options?.fresh === true) yield* Cache.invalidate(cache, key);
    return yield* Cache.get(cache, key);
  });

// Direct fetch helper with error mapping (no concurrency semaphore — SDK manages its own)
const tryRequest = <A>(label: string, fn: () => Promise<A>): Effect.Effect<A, HyperliquidError> =>
  Effect.tryPromise({
    try: fn,
    catch: (cause) => toHyperliquidError(label, cause),
  });

const parseDepthToSigFigs = (depth: number | null | undefined): 2 | 3 | 4 | 5 | null => {
  const parsedDepth = depth === null || depth === undefined ? null : Math.trunc(depth);
  return parsedDepth === 2 || parsedDepth === 3 || parsedDepth === 4 || parsedDepth === 5
    ? parsedDepth
    : null;
};

/**
 * The frontend treats the annotation as 1-hour-stale, so a 1-hour TTL costs no
 * freshness. Keyed by the resolved coin, and Effect's Cache coalesces misses.
 */
const PERP_ANNOTATION_TTL_MS = 60 * 60 * 1_000;
const PERP_ANNOTATION_CACHE_CAPACITY = 512;

/**
 * The SDK rejects an absent annotation with a `ValidationError`; that is an
 * absence, not an upstream fault, so it must not surface at warn.
 */
const isValidationShapeFailure = (error: HyperliquidError): boolean => {
  if (error.kind !== "UPSTREAM") return false;
  const cause = error.cause;
  if (typeof cause !== "object" || cause === null) return false;
  return (
    ("code" in cause && cause.code === "VALIDATION") ||
    ("_tag" in cause && cause["_tag"] === "ValidationError")
  );
};

const lastMissingAnnotationLogAt = new Map<string, number>();

const logMissingAnnotation = (symbol: string): Effect.Effect<void> =>
  Effect.suspend(() => {
    const now = Date.now();
    const last = lastMissingAnnotationLogAt.get(symbol);
    if (last !== undefined && now - last < PERP_ANNOTATION_TTL_MS) return Effect.void;
    lastMissingAnnotationLogAt.set(symbol, now);
    return Effect.logDebug(`[trade-annotation] ${symbol} has no annotation`);
  });

const recoverAnnotationFailure =
  (symbol: string) =>
  (error: HyperliquidError): Effect.Effect<null> =>
    isValidationShapeFailure(error)
      ? logMissingAnnotation(symbol).pipe(Effect.as(null))
      : Effect.logWarning(
          `[trade-annotation] ${symbol} unavailable, continuing without it: ${error.message}`,
          error,
        ).pipe(Effect.as(null));

export type PerpAnnotationSource = {
  readonly perpAnnotation: (params: { coin: string }) => Promise<PerpAnnotationInfoResponse>;
};

export const makePerpAnnotationCache = (
  info: PerpAnnotationSource,
  acquire: () => Effect.Effect<void, HyperliquidError>,
): Effect.Effect<Cache.Cache<string, PerpAnnotationInfoResponse | null, HyperliquidError>> =>
  Cache.make({
    capacity: PERP_ANNOTATION_CACHE_CAPACITY,
    timeToLive: Duration.millis(PERP_ANNOTATION_TTL_MS),
    lookup: (coin: string) =>
      Effect.gen(function* () {
        yield* acquire();
        return yield* tryRequest(`Failed to fetch trade annotation for ${coin}`, () =>
          info.perpAnnotation({ coin }),
        ).pipe(
          Effect.catchIf((error) => error.kind === "UPSTREAM", recoverAnnotationFailure(coin)),
        );
      }),
  });

const toMarketError = (error: TickerSnapshotError): HyperliquidError =>
  new HyperliquidError({
    message: error.message,
    kind: error.kind,
    reason: error.reason,
    symbol: error.symbol,
    tried: error.tried,
    dexes: error.dexes,
    candidates: error.candidates,
    resolved: error.resolved,
    cause: error,
  });

/** A bare name may live on a builder dex or in the spot universe. */
const canLiveOnAnotherDex = (symbol: string): boolean => {
  const normalized = normalizeSymbol(symbol);
  return parseSymbol(symbol).kind === "perp" && !normalized.includes(":") && !symbol.includes("/");
};

const isRateLimitedFailure = (error: unknown): boolean =>
  error instanceof HyperliquidError && error.kind === "RATE_LIMITED";

const describeRefreshFailure = (error: unknown): string =>
  Match.value(error).pipe(
    Match.when(Match.instanceOf(HyperliquidError), (e) => e.message),
    Match.when(Match.instanceOf(Error), (e) => e.message),
    Match.orElse(() => String(error)),
  );

const refreshBackoffMillis = (failures: number, rateLimited: boolean): number => {
  const baseMillis = rateLimited ? REFRESH_RATE_LIMIT_BASE_MS : REFRESH_ERROR_BASE_MS;
  const capMillis = rateLimited ? REFRESH_RATE_LIMIT_MAX_MS : REFRESH_ERROR_MAX_MS;
  const exponential = Math.min(capMillis, baseMillis * 2 ** Math.max(0, failures - 1));
  const jitter = 0.5 + Math.random() * 0.5;
  return Math.round(exponential * jitter);
};

export const makeHyperliquidProvider = () =>
  Effect.gen(function* () {
    const client = yield* HyperliquidClient;
    const limiter = yield* HyperliquidRateLimiter;
    const hlInfo = toHyperliquidInfoClient(client.info);
    const spotIndexRef = yield* Ref.make<Record<string, string>>({});
    const warmedRef = yield* Ref.make(false);
    const tickerSnapshotCache = yield* makeTickerSnapshotCache(hlInfo);
    const acquireFor = (weight: number, options?: AcquireOptions) =>
      limiter.acquire(weight, options).pipe(
        Effect.mapError(
          (error: RateLimitBudgetExhaustedError) =>
            new HyperliquidError({
              message: error.message,
              kind: "RATE_LIMITED",
              cause: error,
            }),
        ),
      );

    // The refresh fibre and a cold request fill call the same 46+20N-weight
    // snapshot, so both go through this deduped entry point.
    const fetchAggregatedMarkets = (): Effect.Effect<
      readonly HyperliquidAggregatedAsset[],
      HyperliquidError
    > =>
      Effect.tryPromise({
        try: () =>
          withDedup(AGGREGATED_SNAPSHOT_DEDUP_KEY, () =>
            Effect.runPromise(
              getAggregatedMarketsSnapshot(hlInfo).pipe(
                Effect.provideService(HyperliquidRateLimiter, limiter),
              ),
            ),
          ),
        catch: (cause) =>
          cause instanceof HyperliquidError
            ? cause
            : toHyperliquidError("Failed to fetch aggregated markets", cause),
      });

    const readSnapshot = (symbol?: string, options?: TickerSnapshotReadOptions) =>
      readTickerSnapshot(tickerSnapshotCache, symbol, options);

    const annotationCache = yield* makePerpAnnotationCache(client.info, () =>
      acquireFor(UNLISTED_INFO_WEIGHT),
    );

    type ResolvedQuery = { readonly snapshot: TickerSnapshot; readonly symbol: string };

    const resolveQuery = (
      symbol: string,
      options?: TickerSnapshotReadOptions,
    ): Effect.Effect<ResolvedQuery, HyperliquidError> =>
      Effect.gen(function* () {
        const scoped = yield* readSnapshot(symbol, options);
        const scopedResult = resolveInternalSymbol(scoped, symbol);
        if (Result.isSuccess(scopedResult)) {
          return { snapshot: scoped, symbol: scopedResult.success };
        }
        if (!canLiveOnAnotherDex(symbol)) {
          return yield* Effect.fail(toMarketError(scopedResult.failure));
        }
        const allDexs = yield* readSnapshot();
        const allResult = resolveInternalSymbol(allDexs, symbol);
        if (Result.isSuccess(allResult)) {
          return { snapshot: allDexs, symbol: allResult.success };
        }
        return yield* Effect.fail(toMarketError(allResult.failure));
      });

    type StoredAggregatedMarkets = {
      readonly markets: readonly HyperliquidAggregatedAsset[];
      readonly fetchedAtMillis: number;
    };
    const lastGoodMarketsRef = yield* Ref.make<StoredAggregatedMarkets | null>(null);

    const storeAggregatedMarkets = (markets: readonly HyperliquidAggregatedAsset[]) =>
      Effect.gen(function* () {
        const fetchedAtMillis = yield* Clock.currentTimeMillis;
        yield* Ref.set(lastGoodMarketsRef, { markets, fetchedAtMillis });

        const spotIndex: Record<string, string> = {};
        for (const asset of markets) {
          if (asset.marketType === "spot") {
            spotIndex[asset.rawCoin] = asset.name;
          }
        }
        yield* Ref.set(spotIndexRef, spotIndex);
        yield* Ref.set(warmedRef, true);
      });

    const readAggregatedMarkets = (): Effect.Effect<
      readonly HyperliquidAggregatedAsset[],
      HyperliquidError
    > =>
      Effect.gen(function* () {
        const lastGood = yield* Ref.get(lastGoodMarketsRef);
        if (lastGood !== null) {
          const ageMillis = (yield* Clock.currentTimeMillis) - lastGood.fetchedAtMillis;
          if (ageMillis <= AGGREGATED_MARKETS_MAX_STALE_MS) return lastGood.markets;
        }
        const markets = yield* fetchAggregatedMarkets();
        yield* storeAggregatedMarkets(markets);
        return markets;
      });

    // Spot pair identifiers need the spot universe's query name ("@1"), which the
    // aggregated markets index already carries; perps go through resolveQuery.
    const resolveSpotPairCoin = (symbol: string): Effect.Effect<string, HyperliquidError> =>
      Effect.gen(function* () {
        yield* readAggregatedMarkets();
        return (yield* Ref.get(spotIndexRef))[symbol] ?? symbol;
      });

    const resolveQueryCoin = (symbol: string): Effect.Effect<string, HyperliquidError> =>
      symbol.includes("/")
        ? resolveSpotPairCoin(symbol)
        : resolveQuery(symbol).pipe(Effect.map((resolved) => resolved.symbol));

    const refreshPipeline = Effect.gen(function* () {
      const aggregatedMarkets = yield* fetchAggregatedMarkets();
      yield* storeAggregatedMarkets(aggregatedMarkets);
    });

    const refreshOnce = guardWithLeaderLock(MARKETS_REFRESH_LOCK_KEY, refreshPipeline);

    const refreshLoop = Effect.gen(function* () {
      let consecutiveFailures = 0;
      while (true) {
        const outcome = yield* Effect.result(refreshOnce);
        if (Result.isSuccess(outcome)) {
          consecutiveFailures = 0;
          yield* Effect.sleep(Duration.millis(REFRESH_INTERVAL_MS));
          continue;
        }
        consecutiveFailures += 1;
        const rateLimited = isRateLimitedFailure(outcome.failure);
        const delayMillis = refreshBackoffMillis(consecutiveFailures, rateLimited);
        yield* Effect.logError(
          `[Hyperliquid] Unified refresh failed (${consecutiveFailures}), cooling down ${delayMillis}ms: ${describeRefreshFailure(outcome.failure)}`,
        );
        yield* Effect.sleep(Duration.millis(delayMillis));
      }
    });

    yield* Effect.forkScoped(refreshLoop);

    return HyperliquidProvider.of({
      getCandleSnapshot: (coin, interval, start, end) =>
        Effect.gen(function* () {
          const internalSymbol = yield* resolveQueryCoin(coin);

          yield* acquireFor(candleSnapshotWeight(candleCountForRange(interval, start, end)), {
            maxWaitMillis: CANDLE_ADMISSION_MAX_WAIT_MS,
          });
          const candles = yield* tryRequest(
            `Failed to fetch candles for ${coin} (${interval})`,
            () =>
              client.info.candleSnapshot({
                req: {
                  coin: internalSymbol,
                  interval: toHlInterval(interval),
                  startTime: start,
                  endTime: end,
                },
              }),
          );

          const raw = yield* parseHlRawCandles(candles).pipe(
            Effect.catchTag("NormalizationError", (e) =>
              Effect.fail(
                new HyperliquidError({ message: `Candle normalization failed: ${e.message}` }),
              ),
            ),
          );
          return normalizeCandles(raw);
        }),

      getAllMids: () => readSnapshot().pipe(Effect.map((s) => s.allMids)),

      getAggregatedMarkets: () => readAggregatedMarkets(),

      isWarm: Ref.get(warmedRef),

      getTicker: (symbol, options?: TickerSnapshotReadOptions) =>
        Effect.gen(function* () {
          const resolved = yield* resolveQuery(symbol, options);
          return yield* Effect.fromResult(
            mapTickerFromSnapshot(resolved.snapshot, resolved.symbol),
          ).pipe(Effect.mapError(toMarketError));
        }),

      getOrderBook: (symbol, depth) =>
        Effect.gen(function* () {
          const internalSymbol = yield* resolveQueryCoin(symbol);
          const nSigFigs = parseDepthToSigFigs(depth);

          yield* acquireFor(INFO_WEIGHTS.l2Book);
          const orderbook = yield* tryRequest(`Failed to fetch orderbook for ${symbol}`, () =>
            client.info.l2Book({ coin: internalSymbol, nSigFigs }),
          );

          return { symbol: normalizeSymbol(symbol), nSigFigs, orderbook };
        }),

      getTradeAnnotation: (symbol) =>
        Effect.gen(function* () {
          const resolved = yield* resolveQuery(symbol);
          const isPerp = isPerpSymbol(resolved.snapshot, resolved.symbol);

          if (!isPerp) {
            return yield* Effect.fail(
              new HyperliquidError({
                message: `Asset not supported or not found in perpetuals universe: ${symbol}`,
                kind: "NOT_FOUND",
              }),
            );
          }

          const annotation = yield* Cache.get(annotationCache, resolved.symbol);

          return { symbol: normalizeSymbol(symbol), annotation };
        }),
    });
  });

// Standalone query functions — direct SDK calls without layer-scoped cache.
// These are used by tests and for one-off queries from non-scoped contexts.

export const getCandleSnapshot = (
  coin: string,
  interval: MarketTimeframe,
  startTime: number,
  endTime: number,
): Effect.Effect<Candle[], HyperliquidError, HyperliquidClient | HyperliquidRateLimiter> =>
  Effect.gen(function* () {
    const { info } = yield* HyperliquidClient;
    yield* acquireCandleSnapshot(candleCountForRange(interval, startTime, endTime), {
      maxWaitMillis: CANDLE_ADMISSION_MAX_WAIT_MS,
    });
    const candles = yield* Effect.tryPromise({
      try: () =>
        info.candleSnapshot({
          req: {
            coin,
            interval: toHlInterval(interval),
            startTime,
            endTime,
          },
        }),
      catch: (cause) =>
        toHyperliquidError(`Failed to fetch candles for ${coin} (${interval})`, cause),
    });
    const raw = yield* parseHlRawCandles(candles).pipe(
      Effect.catchTag("NormalizationError", (e) =>
        Effect.fail(new HyperliquidError({ message: `Candle normalization failed: ${e.message}` })),
      ),
    );
    return normalizeCandles(raw);
  });

export const getAllMids = (): Effect.Effect<
  Record<string, string>,
  HyperliquidError,
  HyperliquidClient | HyperliquidRateLimiter
> =>
  Effect.gen(function* () {
    const { info } = yield* HyperliquidClient;
    yield* acquireInfo("allMids");
    return yield* Effect.tryPromise({
      try: () => withDedup("allMids", () => info.allMids({})),
      catch: (cause) => toHyperliquidError("Failed to fetch all mids", cause),
    }).pipe(
      Effect.retry({
        times: 2,
        schedule: Schedule.exponential("1 seconds"),
        while: (err: HyperliquidError) => err.kind === "RATE_LIMITED",
      }),
    );
  });

export const getTicker = (
  symbol: string,
): Effect.Effect<
  TickerPayload,
  HyperliquidError | TickerSnapshotError,
  HyperliquidClient | HyperliquidRateLimiter
> =>
  Effect.gen(function* () {
    const { info } = yield* HyperliquidClient;
    const hlInfo = toHyperliquidInfoClient(info);
    const snapshot = yield* getTickerSnapshot(hlInfo);
    const internalSymbol = yield* Effect.fromResult(resolveInternalSymbol(snapshot, symbol));
    return yield* Effect.fromResult(mapTickerFromSnapshot(snapshot, internalSymbol));
  });

export const getOrderBook = (
  symbol: string,
  depth?: number,
): Effect.Effect<OrderBookPayload, HyperliquidError, HyperliquidClient | HyperliquidRateLimiter> =>
  Effect.gen(function* () {
    const { info } = yield* HyperliquidClient;
    const hlInfo = toHyperliquidInfoClient(info);
    const snapshot = yield* getTickerSnapshot(hlInfo);
    const internalSymbol = yield* Effect.fromResult(resolveInternalSymbol(snapshot, symbol)).pipe(
      Effect.mapError(toMarketError),
    );

    const nSigFigs = parseDepthToSigFigs(depth);

    yield* acquireInfo("l2Book");
    const orderbook = yield* Effect.tryPromise({
      try: () => info.l2Book({ coin: internalSymbol, nSigFigs }),
      catch: (cause) =>
        cause instanceof HyperliquidError
          ? cause
          : toHyperliquidError(`Failed to fetch orderbook for ${symbol}`, cause),
    });
    return { symbol: normalizeSymbol(symbol), nSigFigs, orderbook };
  });

export const getTradeAnnotation = (
  symbol: string,
): Effect.Effect<
  { symbol: string; annotation: PerpAnnotationInfoResponse | null },
  HyperliquidError,
  HyperliquidClient | HyperliquidRateLimiter
> =>
  Effect.gen(function* () {
    const { info } = yield* HyperliquidClient;
    const hlInfo = toHyperliquidInfoClient(info);
    const snapshot = yield* getTickerSnapshot(hlInfo);
    const internalSymbol = yield* Effect.fromResult(resolveInternalSymbol(snapshot, symbol)).pipe(
      Effect.mapError(toMarketError),
    );
    const isPerp = isPerpSymbol(snapshot, internalSymbol);
    if (!isPerp) {
      return yield* Effect.fail(
        new HyperliquidError({
          message: `Asset not supported or not found in perpetuals universe: ${symbol}`,
          kind: "NOT_FOUND",
        }),
      );
    }
    yield* acquireUnlistedInfo;
    const annotation = yield* Effect.tryPromise({
      try: () => info.perpAnnotation({ coin: internalSymbol }),
      catch: (cause) =>
        cause instanceof HyperliquidError
          ? cause
          : toHyperliquidError(`Failed to fetch trade annotation for ${symbol}`, cause),
    }).pipe(Effect.catchIf((error) => error.kind === "UPSTREAM", recoverAnnotationFailure(symbol)));
    return { symbol: normalizeSymbol(symbol), annotation };
  });
