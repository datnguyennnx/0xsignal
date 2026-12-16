import { beforeEach, describe, expect, it, vi } from "vitest";
import { Context, Effect, Fiber, Layer, Logger } from "effect";
import { TestClock } from "effect/testing";
import type { InfoClient } from "@0xsignal/sdk-hyperliquid";
import { asDecimal } from "@0xsignal/sdk-hyperliquid";
import type { HyperliquidInfoClient } from "../types";
import { HyperliquidProvider } from "../types";
import { HyperliquidError } from "../errors";
import { hyperliquidProviderLayer } from "../layer";
import { HyperliquidClient } from "../client";
import { layerUnlimited as rateLimiterUnlimited } from "../../rate-limit";

const metaResponse = (names: readonly string[]) => ({
  universe: names.map((name) => ({ name, szDecimals: 2, maxLeverage: 50, marginTableId: 0 })),
  marginTables: [],
});

const perpCtx = () => ({
  funding: asDecimal("0"),
  openInterest: asDecimal("0"),
  prevDayPx: asDecimal("0"),
  dayNtlVlm: asDecimal("1000"),
  premium: null,
  oraclePx: asDecimal("100"),
  markPx: asDecimal("100"),
  midPx: null,
  impactPxs: null,
});

const createMockInfoClient = () => ({
  metaAndAssetCtxs: vi.fn<HyperliquidInfoClient["metaAndAssetCtxs"]>(),
  allMids: vi.fn<HyperliquidInfoClient["allMids"]>().mockResolvedValue({ BTC: asDecimal("100") }),
  perpCategories: vi
    .fn<NonNullable<HyperliquidInfoClient["perpCategories"]>>()
    .mockResolvedValue([]),
  perpConciseAnnotations: vi
    .fn<NonNullable<HyperliquidInfoClient["perpConciseAnnotations"]>>()
    .mockResolvedValue([]),
  perpDexs: vi.fn<NonNullable<HyperliquidInfoClient["perpDexs"]>>().mockResolvedValue([]),
  spotMeta: vi
    .fn<NonNullable<HyperliquidInfoClient["spotMeta"]>>()
    .mockResolvedValue({ universe: [], tokens: [] }),
  spotMetaAndAssetCtxs: vi
    .fn<NonNullable<HyperliquidInfoClient["spotMetaAndAssetCtxs"]>>()
    .mockResolvedValue([{ universe: [], tokens: [] }, []]),
  meta: vi
    .fn<HyperliquidInfoClient["meta"]>()
    .mockResolvedValue({ universe: [], marginTables: [] }),
});

let mockInfoClient: ReturnType<typeof createMockInfoClient>;

const makeClientLayer = () =>
  Layer.mergeAll(
    Layer.succeed(
      HyperliquidClient,
      HyperliquidClient.of({
        info: mockInfoClient as unknown as InfoClient,
      }),
    ),
    rateLimiterUnlimited,
  );

const rateLimited = (message = "rate limited") =>
  new HyperliquidError({ message, kind: "RATE_LIMITED" });

const flushUntil = <E, R>(ready: Effect.Effect<boolean, E, R>) =>
  Effect.gen(function* () {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      if (yield* ready) return;
      yield* Effect.yieldNow;
    }
  });

const settle = flushUntil(Effect.succeed(false));

const buildProvider = Effect.gen(function* () {
  const context = yield* Layer.build(
    hyperliquidProviderLayer.pipe(Layer.provide(makeClientLayer())),
  );
  return Context.get(context, HyperliquidProvider);
});

describe("Hyperliquid provider refresh resilience", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockInfoClient = createMockInfoClient();
    mockInfoClient.metaAndAssetCtxs.mockResolvedValue([metaResponse(["BTC"]), [perpCtx()]]);
  });

  it("backs off exponentially on RATE_LIMITED failures, logs once per cooldown, and resets on success", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    mockInfoClient.metaAndAssetCtxs.mockRejectedValue(rateLimited());

    const calls = () => mockInfoClient.metaAndAssetCtxs.mock.calls.length;
    const levels: Array<string> = [];
    const sink = Logger.make<unknown, void>(({ logLevel }) => {
      levels.push(String(logLevel));
    });
    const errors = () => levels.filter((level) => level === "Error").length;

    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const provider = yield* buildProvider;
        const warm = provider.isWarm ?? Effect.succeed(false);

        yield* flushUntil(Effect.sync(() => errors() >= 1));
        yield* settle;
        const first = { calls: calls(), errors: errors() };

        yield* TestClock.adjust("11999 millis");
        yield* settle;
        const duringFirstCooldown = { calls: calls(), errors: errors() };

        yield* TestClock.adjust("1 millis");
        yield* flushUntil(Effect.sync(() => errors() >= 2));
        yield* settle;
        const second = { calls: calls(), errors: errors() };

        yield* TestClock.adjust("23999 millis");
        yield* settle;
        const duringSecondCooldown = calls();

        yield* TestClock.adjust("1 millis");
        yield* flushUntil(Effect.sync(() => errors() >= 3));
        yield* settle;

        mockInfoClient.metaAndAssetCtxs.mockResolvedValue([metaResponse(["BTC"]), [perpCtx()]]);
        yield* TestClock.adjust("47999 millis");
        yield* settle;
        const duringThirdCooldown = calls();
        yield* TestClock.adjust("1 millis");
        yield* flushUntil(warm);
        yield* settle;
        const afterSuccess = { calls: calls(), errors: errors() };

        mockInfoClient.metaAndAssetCtxs.mockRejectedValue(rateLimited("again"));
        yield* TestClock.adjust("23999 millis");
        yield* settle;
        const duringSuccessInterval = calls();
        yield* TestClock.adjust("1 millis");
        yield* flushUntil(Effect.sync(() => errors() >= 4));
        yield* settle;
        yield* TestClock.adjust("11999 millis");
        yield* settle;
        const afterResetDuringCooldown = calls();
        yield* TestClock.adjust("1 millis");
        yield* flushUntil(Effect.sync(() => calls() >= 6));

        return {
          first,
          duringFirstCooldown,
          second,
          duringSecondCooldown,
          duringThirdCooldown,
          afterSuccess,
          duringSuccessInterval,
          afterResetDuringCooldown,
          finalCalls: calls(),
        };
      }).pipe(
        Effect.scoped,
        Effect.provide(TestClock.layer()),
        Effect.provide(Logger.layer([sink])),
      ),
    );

    expect(result.first).toEqual({ calls: 1, errors: 1 });
    expect(result.duringFirstCooldown).toEqual({ calls: 1, errors: 1 });
    expect(result.second).toEqual({ calls: 2, errors: 2 });
    expect(result.duringSecondCooldown).toBe(2);
    expect(result.duringThirdCooldown).toBe(3);
    expect(result.afterSuccess).toEqual({ calls: 4, errors: 3 });
    expect(result.duringSuccessInterval).toBe(4);
    expect(result.afterResetDuringCooldown).toBe(5);
    expect(result.finalCalls).toBe(6);
  });

  it("serves the last good snapshot past cache expiry and keeps refreshing in the background", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const levels: Array<string> = [];
    const sink = Logger.make<unknown, void>(({ logLevel }) => {
      levels.push(String(logLevel));
    });
    const errors = () => levels.filter((level) => level === "Error").length;

    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const provider = yield* buildProvider;
        const warm = provider.isWarm ?? Effect.succeed(false);
        yield* flushUntil(warm);
        const first = yield* provider.getAggregatedMarkets();

        mockInfoClient.metaAndAssetCtxs.mockRejectedValue(rateLimited());
        const callsBeforeFailures = mockInfoClient.metaAndAssetCtxs.mock.calls.length;
        yield* TestClock.adjust("24 seconds");
        yield* flushUntil(Effect.sync(() => errors() >= 1));
        yield* TestClock.adjust("12 seconds");
        yield* flushUntil(Effect.sync(() => errors() >= 2));
        yield* TestClock.adjust("24 seconds");
        yield* flushUntil(Effect.sync(() => errors() >= 3));
        yield* settle;
        const callsAfterFailures = mockInfoClient.metaAndAssetCtxs.mock.calls.length;
        expect(callsAfterFailures).toBeGreaterThan(callsBeforeFailures);

        yield* TestClock.adjust("1 millis");
        const stale = yield* provider.getAggregatedMarkets();
        const callsAfterStaleRead = mockInfoClient.metaAndAssetCtxs.mock.calls.length;

        mockInfoClient.metaAndAssetCtxs.mockResolvedValue([
          metaResponse(["BTC", "ETH"]),
          [perpCtx(), perpCtx()],
        ]);
        yield* TestClock.adjust("48 seconds");
        yield* flushUntil(
          Effect.gen(function* () {
            const markets = yield* provider.getAggregatedMarkets();
            return markets.some((asset) => asset.rawCoin === "ETH");
          }),
        );
        const recovered = yield* provider.getAggregatedMarkets();

        return {
          first: first.map((asset) => asset.rawCoin),
          stale: stale.map((asset) => asset.rawCoin),
          recovered: recovered.map((asset) => asset.rawCoin),
          callsAfterFailures,
          callsAfterStaleRead,
        };
      }).pipe(
        Effect.scoped,
        Effect.provide(TestClock.layer()),
        Effect.provide(Logger.layer([sink])),
      ),
    );

    expect(result.first).toEqual(["BTC"]);
    expect(result.stale).toEqual(["BTC"]);
    expect(result.recovered).toEqual(["BTC", "ETH"]);
    expect(result.callsAfterStaleRead).toBe(result.callsAfterFailures);
  });

  it("stops serving stale snapshots after the ten-minute bound and surfaces the error", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    const error = await Effect.runPromise(
      Effect.gen(function* () {
        const provider = yield* buildProvider;
        const warm = provider.isWarm ?? Effect.succeed(false);
        yield* flushUntil(warm);

        mockInfoClient.metaAndAssetCtxs.mockRejectedValue(rateLimited());
        yield* TestClock.adjust("10 minutes");
        yield* TestClock.adjust("1 millis");
        yield* settle;
        return yield* provider.getAggregatedMarkets().pipe(Effect.flip);
      }).pipe(Effect.scoped, Effect.provide(TestClock.layer())),
    );

    expect(error).toBeInstanceOf(HyperliquidError);
    expect(error.kind).toBe("RATE_LIMITED");
  });

  it("surfaces the error when no aggregated snapshot has ever succeeded", async () => {
    mockInfoClient.metaAndAssetCtxs.mockRejectedValue(rateLimited());

    const error = await Effect.runPromise(
      Effect.gen(function* () {
        const provider = yield* buildProvider;
        return yield* provider.getAggregatedMarkets().pipe(Effect.flip);
      }).pipe(Effect.scoped, Effect.provide(TestClock.layer())),
    );

    expect(error).toBeInstanceOf(HyperliquidError);
    expect(error.kind).toBe("RATE_LIMITED");
  });

  it("single-flights concurrent cold getAggregatedMarkets fetches", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockInfoClient.metaAndAssetCtxs.mockImplementation(async () => {
      await gate;
      return [metaResponse(["BTC"]), [perpCtx()]];
    });

    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const provider = yield* buildProvider;
        const fiber = yield* Effect.all(
          [provider.getAggregatedMarkets(), provider.getAggregatedMarkets()],
          { concurrency: "unbounded" },
        ).pipe(Effect.forkChild);

        yield* flushUntil(Effect.sync(() => mockInfoClient.metaAndAssetCtxs.mock.calls.length > 0));
        yield* settle;
        const callsWhileInFlight = mockInfoClient.metaAndAssetCtxs.mock.calls.length;
        release();
        const [first, second] = yield* Fiber.join(fiber);
        return {
          callsWhileInFlight,
          first: first.map((asset) => asset.rawCoin),
          second: second.map((asset) => asset.rawCoin),
        };
      }).pipe(Effect.scoped, Effect.provide(TestClock.layer())),
    );

    expect(result.callsWhileInFlight).toBe(1);
    expect(result.first).toEqual(["BTC"]);
    expect(result.second).toEqual(["BTC"]);
  });
});
