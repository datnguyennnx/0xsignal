import { beforeEach, describe, it, expect, mock } from "bun:test";
import { Context, Effect, Layer, Logger, References, Schema, Cache } from "effect";
import { TestClock } from "effect/testing";
import type { InfoClient } from "@0xsignal/sdk-hyperliquid";
import { asDecimal, TransportError, ValidationError } from "@0xsignal/sdk-hyperliquid";
import type {
  MetaAndAssetCtxsInfoResponse,
  MetaInfoResponse,
} from "@0xsignal/sdk-hyperliquid/info";
import { MarketTimeframeSchema } from "../../../../modules/market-data";
import {
  getCandleSnapshot,
  getAllMids,
  getTicker,
  getOrderBook,
  getTradeAnnotation,
  makePerpAnnotationCache,
} from "../provider";
import { HyperliquidClient } from "../client";
import { HyperliquidError } from "../errors";
import { hyperliquidProviderLayer } from "../layer";
import { HyperliquidProvider, type HyperliquidInfoClient } from "../types";
import { layerUnlimited as rateLimiterUnlimited } from "../../rate-limit";

type Meta = MetaInfoResponse;
type AssetCtx = Awaited<ReturnType<InfoClient["metaAndAssetCtxs"]>>[1][number];

const metaResponse = (names: readonly string[]): Meta => ({
  universe: names.map((name) => ({ name, szDecimals: 2, maxLeverage: 50, marginTableId: 0 })),
  marginTables: [],
});

const perpDex = (name: string) => ({
  name,
  fullName: name,
  deployer: "0x0",
  oracleUpdater: null,
  feeRecipient: null,
  assetToStreamingOiCap: null,
  assetToFundingMultiplier: null,
});

type AssetCtxInput = {
  markPx: string;
  midPx: string | null;
  prevDayPx: string;
  dayNtlVlm: string;
  openInterest: string;
  funding: string;
};

const assetCtx = (values: AssetCtxInput): AssetCtx =>
  ({
    ...values,
    premium: null,
    oraclePx: values.markPx,
    impactPxs: null,
    dayBaseVlm: "0",
  }) as unknown as AssetCtx;

const timeframe = Schema.decodeUnknownSync(MarketTimeframeSchema)("1m");

const captureRejection = async (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => {
      throw new Error("Expected rejection");
    },
    (cause: unknown) => cause,
  );

const metaByDex =
  (namesByDex: Record<string, readonly string[]>) =>
  (params?: { dex?: string }): Promise<MetaAndAssetCtxsInfoResponse> => {
    const names = namesByDex[params?.dex ?? ""] ?? [];
    return Promise.resolve([metaResponse(names), []]);
  };

const createMockInfoClient = () => ({
  candleSnapshot: mock<InfoClient["candleSnapshot"]>(),
  meta: mock<InfoClient["meta"]>(),
  metaAndAssetCtxs: mock<HyperliquidInfoClient["metaAndAssetCtxs"]>(),
  allMids: mock(),
  perpCategories: mock<NonNullable<HyperliquidInfoClient["perpCategories"]>>(),
  perpConciseAnnotations: mock<
    NonNullable<HyperliquidInfoClient["perpConciseAnnotations"]>
  >().mockResolvedValue([]),
  perpDexs: mock<NonNullable<HyperliquidInfoClient["perpDexs"]>>().mockResolvedValue([]),
  spotMeta: mock<NonNullable<HyperliquidInfoClient["spotMeta"]>>().mockResolvedValue({
    universe: [],
    tokens: [],
  }),
  l2Book: mock(),
  perpAnnotation: mock<InfoClient["perpAnnotation"]>(),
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

describe("Hyperliquid Providers", () => {
  beforeEach(() => {
    mock.restore();
    mockInfoClient = createMockInfoClient();
  });

  it("getCandleSnapshot should call SDK and normalize results", async () => {
    mockInfoClient.candleSnapshot.mockResolvedValue([
      { t: 1000, T: 2000, s: "BTC", i: "1m", o: "1", h: "2", l: "0.5", c: "1.5", v: "10", n: 5 },
    ] as never);
    mockInfoClient.allMids.mockResolvedValue({});
    mockInfoClient.metaAndAssetCtxs.mockResolvedValue([metaResponse([]), []]);

    const clientLayer = makeClientLayer();

    const program = getCandleSnapshot("BTC", timeframe, 0, 2000);
    const result = await Effect.runPromise(program.pipe(Effect.provide(clientLayer)));

    expect(mockInfoClient.candleSnapshot).toHaveBeenCalledWith({
      req: {
        coin: "BTC",
        interval: "1m",
        startTime: 0,
        endTime: 2000,
      },
    });
    expect(result).toHaveLength(1);
    expect(result[0].open).toBe(asDecimal("1"));
  });

  it("should wrap HL SDK errors into HyperliquidError", async () => {
    mockInfoClient.allMids.mockRejectedValue(new Error("Rate Limit"));

    const clientLayer = makeClientLayer();

    const program = getAllMids().pipe(Effect.provide(clientLayer));

    const error = await captureRejection(Effect.runPromise(program));
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("Failed to fetch all mids");
  });

  it("getTicker should map allMids into stable payload", async () => {
    mockInfoClient.metaAndAssetCtxs.mockResolvedValue([
      metaResponse(["BTC"]),
      [
        assetCtx({
          markPx: "101",
          midPx: "101.25",
          prevDayPx: "99",
          dayNtlVlm: "10000",
          openInterest: "2500",
          funding: "0.0002",
        }),
      ],
    ]);
    mockInfoClient.allMids.mockResolvedValue({ BTC: "101.25" });

    const clientLayer = makeClientLayer();

    const result = await Effect.runPromise(getTicker("btc").pipe(Effect.provide(clientLayer)));

    expect(result).toEqual({
      symbol: "BTC",
      mid: asDecimal("101.25"),
      markPx: asDecimal("101"),
      midPx: asDecimal("101.25"),
      prevDayPx: asDecimal("99"),
      dayNtlVlm: asDecimal("10000"),
      openInterest: asDecimal("2500"),
      funding: asDecimal("0.0002"),
    });
  });

  it("getTicker should return not found when symbol does not exist", async () => {
    mockInfoClient.metaAndAssetCtxs.mockResolvedValue([
      metaResponse(["BTC"]),
      [
        assetCtx({
          markPx: "101",
          midPx: "101.25",
          prevDayPx: "99",
          dayNtlVlm: "10000",
          openInterest: "2500",
          funding: "0.0002",
        }),
      ],
    ]);
    mockInfoClient.allMids.mockResolvedValue({ BTC: "101.25" });

    const clientLayer = makeClientLayer();

    const error = await captureRejection(
      Effect.runPromise(getTicker("XRP").pipe(Effect.provide(clientLayer))),
    );
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("Symbol not found: XRP");
  });

  it("getTicker resolves a coin that only exists on a builder dex", async () => {
    mockInfoClient.perpDexs.mockResolvedValue([perpDex("xyz")]);
    mockInfoClient.metaAndAssetCtxs.mockImplementation(
      metaByDex({ "": ["BTC"], xyz: ["xyz:ONLY"] }),
    );
    mockInfoClient.allMids.mockResolvedValue({ "xyz:ONLY": "5" });

    const result = await Effect.runPromise(
      getTicker("ONLY").pipe(Effect.provide(makeClientLayer())),
    );

    expect(result.symbol).toBe("xyz:ONLY");
    expect(result.mid).toBe(asDecimal("5"));
  });

  it("getTicker reports an ambiguity when two builder dexes share a coin", async () => {
    mockInfoClient.perpDexs.mockResolvedValue([perpDex("xyz"), perpDex("abc")]);
    mockInfoClient.metaAndAssetCtxs.mockImplementation(
      metaByDex({ "": ["BTC"], xyz: ["xyz:ONLY"], abc: ["abc:ONLY"] }),
    );
    mockInfoClient.allMids.mockResolvedValue({});

    const error = await captureRejection(
      Effect.runPromise(getTicker("ONLY").pipe(Effect.provide(makeClientLayer()))),
    );
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("ambig");
  });

  it("getOrderBook should call l2Book with normalized symbol", async () => {
    mockInfoClient.allMids.mockResolvedValue({});
    mockInfoClient.metaAndAssetCtxs.mockResolvedValue([metaResponse(["ETH"]), []]);
    mockInfoClient.l2Book.mockResolvedValue({
      coin: "ETH",
      time: 123,
      levels: [[], []],
    });

    const clientLayer = makeClientLayer();

    const result = await Effect.runPromise(
      getOrderBook("eth", 3).pipe(Effect.provide(clientLayer)),
    );

    expect(mockInfoClient.l2Book).toHaveBeenCalledWith({ coin: "ETH", nSigFigs: 3 });
    expect(result.symbol).toBe("ETH");
    expect(result.nSigFigs).toBe(3);
  });

  it("getOrderBook should keep builder-perp dex lowercase while normalizing coin", async () => {
    mockInfoClient.allMids.mockResolvedValue({});
    mockInfoClient.metaAndAssetCtxs.mockResolvedValue([metaResponse(["dex:CL"]), []]);
    mockInfoClient.l2Book.mockResolvedValue({
      coin: "dex:CL",
      time: 123,
      levels: [[], []],
    });

    const clientLayer = makeClientLayer();

    const result = await Effect.runPromise(
      getOrderBook("DEX:clusdt", 4).pipe(Effect.provide(clientLayer)),
    );

    // normalizeSymbol("DEX:clusdt") resolves to "dex:CL" (strips USDT suffix, lowercases dex)
    expect(mockInfoClient.l2Book).toHaveBeenCalledWith({ coin: "dex:CL", nSigFigs: 4 });
    expect(result.symbol).toBe("dex:CL");
  });

  it("getOrderBook defaults to null nSigFigs (full precision) when depth not specified", async () => {
    mockInfoClient.allMids.mockResolvedValue({});
    mockInfoClient.metaAndAssetCtxs.mockResolvedValue([metaResponse(["BTC"]), []]);
    mockInfoClient.l2Book.mockResolvedValue({
      coin: "BTC",
      time: 123,
      levels: [[], []],
    });

    const clientLayer = makeClientLayer();

    const result = await Effect.runPromise(getOrderBook("btc").pipe(Effect.provide(clientLayer)));

    expect(mockInfoClient.l2Book).toHaveBeenCalledWith({ coin: "BTC", nSigFigs: null });
    expect(result.nSigFigs).toBeNull();
  });

  it("getTradeAnnotation should call perpAnnotation", async () => {
    mockInfoClient.metaAndAssetCtxs.mockResolvedValue([metaResponse(["SOL"]), []]);
    mockInfoClient.allMids.mockResolvedValue({ SOL: "100" });
    mockInfoClient.perpAnnotation.mockResolvedValue({
      category: "major",
      description: "Major market",
    });

    const clientLayer = makeClientLayer();

    const result = await Effect.runPromise(
      getTradeAnnotation("sol").pipe(Effect.provide(clientLayer)),
    );

    expect(mockInfoClient.perpAnnotation).toHaveBeenCalledWith({ coin: "SOL" });
    expect(result.symbol).toBe("SOL");
    expect(result.annotation).toEqual({
      category: "major",
      description: "Major market",
    });
  });

  it("getTradeAnnotation should preserve builder-perp canonical symbol", async () => {
    mockInfoClient.allMids.mockResolvedValue({});
    mockInfoClient.metaAndAssetCtxs.mockResolvedValue([metaResponse(["dex:CL"]), []]);
    mockInfoClient.perpAnnotation.mockResolvedValue({
      category: "major",
      description: "Major market",
    });

    const clientLayer = makeClientLayer();

    const result = await Effect.runPromise(
      getTradeAnnotation("DEX:clusdt").pipe(Effect.provide(clientLayer)),
    );

    // The ticker snapshot resolves DEX:clusdt to dex:CL (from universe),
    // so perpAnnotation is called with dex:CL
    expect(mockInfoClient.perpAnnotation).toHaveBeenCalledWith({ coin: "dex:CL" });
    // But the return symbol is normalized from the input
    expect(result.symbol).toBe("dex:CL");
    expect(result.annotation).toEqual({ category: "major", description: "Major market" });
  });

  it("getTradeAnnotation resolves with a null annotation when the upstream fails", async () => {
    mockInfoClient.metaAndAssetCtxs.mockResolvedValue([metaResponse(["SOL"]), []]);
    mockInfoClient.allMids.mockResolvedValue({ SOL: "100" });
    mockInfoClient.perpAnnotation.mockRejectedValue(
      new TransportError(new Error("socket hang up")),
    );

    const result = await Effect.runPromise(
      getTradeAnnotation("sol").pipe(Effect.provide(makeClientLayer())),
    );

    expect(result.symbol).toBe("SOL");
    expect(result.annotation).toBeNull();
  });

  it("getTradeAnnotation still rejects a non-upstream failure", async () => {
    mockInfoClient.metaAndAssetCtxs.mockResolvedValue([metaResponse(["SOL"]), []]);
    mockInfoClient.allMids.mockResolvedValue({ SOL: "100" });
    mockInfoClient.perpAnnotation.mockRejectedValue(
      new HyperliquidError({ message: "annotation rejected", kind: "BAD_REQUEST" }),
    );

    const error = await captureRejection(
      Effect.runPromise(getTradeAnnotation("sol").pipe(Effect.provide(makeClientLayer()))),
    );
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("annotation rejected");
  });

  it("getTradeAnnotation downgrades an absent annotation but warns on a real upstream fault", async () => {
    mockInfoClient.metaAndAssetCtxs.mockResolvedValue([metaResponse(["BTC"]), []]);
    mockInfoClient.allMids.mockResolvedValue({ BTC: "100" });

    const run = async () => {
      const levels: string[] = [];
      const sink = Logger.make<unknown, void>(({ logLevel }) => {
        levels.push(logLevel);
      });
      const result = await Effect.runPromise(
        getTradeAnnotation("btc").pipe(
          Effect.provide(makeClientLayer()),
          Effect.provide(Logger.layer([sink])),
          Effect.provideService(References.MinimumLogLevel, "Debug"),
        ),
      );
      return { annotation: result.annotation, levels };
    };

    mockInfoClient.perpAnnotation.mockRejectedValueOnce(
      new ValidationError("perpAnnotation", "object"),
    );
    const absent = await run();
    expect(absent.annotation).toBeNull();
    expect(absent.levels).not.toContain("Warn");
    expect(absent.levels).toContain("Debug");

    mockInfoClient.perpAnnotation.mockRejectedValueOnce(
      new TransportError(new Error("socket hang up")),
    );
    const upstream = await run();
    expect(upstream.annotation).toBeNull();
    expect(upstream.levels.filter((level) => level === "Warn")).toHaveLength(1);
  });

  it("caches perp annotations and coalesces concurrent misses", async () => {
    mockInfoClient.perpAnnotation.mockResolvedValue({
      category: "major",
      description: "Major market",
    });

    const cache = await Effect.runPromise(
      makePerpAnnotationCache(mockInfoClient, () => Effect.void),
    );

    const [first, second] = await Effect.runPromise(
      Effect.all([Cache.get(cache, "SOL"), Cache.get(cache, "SOL")], {
        concurrency: "unbounded",
      }),
    );
    await Effect.runPromise(Cache.get(cache, "SOL"));

    expect(mockInfoClient.perpAnnotation).toHaveBeenCalledTimes(1);
    expect(first).toEqual(second);
  });

  it("keeps the 24s aggregated-markets refresh fibre alive under the layer scope", async () => {
    mockInfoClient.metaAndAssetCtxs.mockResolvedValue([metaResponse(["BTC"]), []]);
    mockInfoClient.allMids.mockResolvedValue({ BTC: "100" });
    mockInfoClient.perpDexs.mockResolvedValue([]);
    mockInfoClient.perpCategories.mockResolvedValue([]);
    mockInfoClient.spotMeta.mockResolvedValue({ universe: [], tokens: [] });

    const calls = () => mockInfoClient.metaAndAssetCtxs.mock.calls.length;
    const flushUntil = (ready: Effect.Effect<boolean>) =>
      Effect.gen(function* () {
        for (let attempt = 0; attempt < 100; attempt += 1) {
          if (yield* ready) return;
          yield* Effect.yieldNow;
        }
      });

    const counts = await Effect.runPromise(
      Effect.gen(function* () {
        const context = yield* Layer.build(
          hyperliquidProviderLayer.pipe(Layer.provide(makeClientLayer())),
        );
        const provider = Context.get(context, HyperliquidProvider);
        const warm = provider.isWarm ?? Effect.succeed(false);

        // The refresh pipeline is promise-backed upstream, so drain the event
        // loop between fake-clock reads rather than polling wall time.
        yield* flushUntil(Effect.sync(() => calls() >= 1));
        const afterBuild = calls();
        yield* flushUntil(warm);
        const warmAfterFirstTick = yield* warm;

        yield* TestClock.adjust("24 seconds");
        yield* flushUntil(Effect.sync(() => calls() > afterBuild));

        return { afterBuild, afterTick: calls(), warmAfterFirstTick };
      }).pipe(Effect.scoped, Effect.provide(TestClock.layer())),
    );

    expect(counts.warmAfterFirstTick).toBe(true);
    expect(counts.afterTick).toBeGreaterThan(counts.afterBuild);
  });
});
