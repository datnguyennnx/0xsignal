/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { act, cleanup, renderHook } from "@testing-library/react";

import type { MarketStreamPort } from "@/core/market-stream-port";

const { bookWriteMeta, routeMarketMessageToStore, useHyperliquidWs } =
  await import("./use-hyperliquid-ws");
const { decodeMarketWsMessage } = await import("../utils/market-stream-decoder");
const { cancelTradesFlush, useMarketDataStore } = await import("@/stores/use-market-data-store");

const LEVELS = [[{ px: "100", sz: "1", n: 1 }], [{ px: "101", sz: "1", n: 1 }]];

const CAPTURED_TRADES = [
  {
    coin: "BTC",
    side: "B",
    px: "74049.0",
    sz: "0.22207",
    hash: "0xabc",
    time: 1794388497188,
    tid: 123,
    users: ["0x1", "0x2"],
  },
];

describe("bookWriteMeta", () => {
  test("a merged frame forwards its time and degraded legs", () => {
    expect(
      bookWriteMeta({
        type: "snapshot",
        levels: LEVELS,
        time: 1794388497188,
        degraded: ["slow"],
      }),
    ).toEqual({ time: 1794388497188, degraded: ["slow"] });
  });

  test("a REST seed snapshot has no arrival metadata to forward", () => {
    expect(bookWriteMeta({ type: "snapshot", levels: LEVELS })).toEqual({});
  });

  test("a malformed degraded list is not forwarded", () => {
    expect(
      bookWriteMeta({ type: "snapshot", levels: LEVELS, degraded: ["fast", "stale"] }),
    ).toEqual({});
  });

  test("a non-finite time is not forwarded", () => {
    expect(bookWriteMeta({ type: "snapshot", levels: LEVELS, time: Number.NaN })).toEqual({});
  });
});

describe("trades routing", () => {
  type FrameCallback = (time: number) => void;

  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;
  let pendingFrame: FrameCallback | null = null;

  const flushFrame = (): void => {
    const callback = pendingFrame;
    pendingFrame = null;
    callback?.(0);
  };

  beforeEach(() => {
    pendingFrame = null;
    globalThis.requestAnimationFrame = (callback: FrameRequestCallback): number => {
      pendingFrame = callback;
      return 1;
    };
    globalThis.cancelAnimationFrame = (): void => {
      pendingFrame = null;
    };
    useMarketDataStore.setState({ trades: {} });
  });

  afterEach(() => {
    cancelTradesFlush();
    pendingFrame = null;
    useMarketDataStore.setState({ trades: {} });
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
  });

  test("a captured trade frame decodes and reaches the store", () => {
    const decoded = decodeMarketWsMessage(
      JSON.stringify({ channel: "trades", data: CAPTURED_TRADES }),
      "trades",
    );

    expect(decoded.kind).toBe("market");
    if (decoded.kind !== "market") return;

    routeMarketMessageToStore(decoded.payload, decoded.channel, decoded.meta);
    flushFrame();

    expect(useMarketDataStore.getState().trades["BTC"]?.[0]).toEqual({
      px: 74049,
      sz: 0.22207,
      time: 1794388497188,
      side: "buy",
      hash: "0xabc",
      tid: 123,
    });
  });

  test("a direct batch routes under the coin carried by the frame", () => {
    routeMarketMessageToStore(CAPTURED_TRADES, "trades");
    flushFrame();

    expect(useMarketDataStore.getState().trades["BTC"]?.[0]?.tid).toBe(123);
  });

  test("a spot frame writes under the caller's display symbol", () => {
    const spotTrades = [{ ...CAPTURED_TRADES[0], coin: "@107" }];

    routeMarketMessageToStore(spotTrades, "trades", { coin: "@107" }, "PURR/USDC");
    flushFrame();

    expect(useMarketDataStore.getState().trades["PURR/USDC"]?.[0]?.tid).toBe(123);
    expect(useMarketDataStore.getState().trades["@107"]).toBeUndefined();
  });

  test("a perp frame writes under the perp symbol", () => {
    routeMarketMessageToStore(CAPTURED_TRADES, "trades", { coin: "BTC" }, "BTC");
    flushFrame();

    expect(useMarketDataStore.getState().trades["BTC"]?.[0]?.tid).toBe(123);
  });

  test("two routed frames coalesce into one store write", () => {
    const commits = { count: 0 };
    const stop = useMarketDataStore.subscribe((state, previous) => {
      if (state.trades !== previous.trades) commits.count += 1;
    });

    routeMarketMessageToStore(CAPTURED_TRADES, "trades", { coin: "BTC" }, "BTC");
    routeMarketMessageToStore(
      [{ ...CAPTURED_TRADES[0], tid: 456, time: 1794388497189 }],
      "trades",
      { coin: "BTC" },
      "BTC",
    );
    expect(commits.count).toBe(0);
    flushFrame();

    expect(commits.count).toBe(1);
    expect(useMarketDataStore.getState().trades["BTC"]?.map((tick) => tick.tid)).toEqual([
      456, 123,
    ]);
    stop();
  });

  test("an empty batch resolves the symbol but writes nothing", () => {
    routeMarketMessageToStore([], "trades", { coin: "@107" }, "PURR/USDC");
    flushFrame();

    expect(useMarketDataStore.getState().trades).toEqual({});
  });
});

describe("useHyperliquidWs lifecycle", () => {
  const createClient = () => {
    let subscribes = 0;
    let unsubscribes = 0;
    let lastCallbacks: Parameters<MarketStreamPort["subscribe"]>[1] | null = null;
    const client: MarketStreamPort = {
      subscribe: (_subscription, callbacks) => {
        subscribes += 1;
        lastCallbacks = callbacks;
        return Promise.resolve({
          unsubscribe: () => {
            unsubscribes += 1;
          },
        });
      },
      getStatus: () => ({ source: "backend", state: "idle", reason: null }),
    };
    return {
      client,
      subscribeCalls: () => subscribes,
      unsubscribeCalls: () => unsubscribes,
      callbacks: () => lastCallbacks,
    };
  };

  afterEach(() => {
    cleanup();
    useMarketDataStore.setState({ marketStreamClient: null });
  });

  test("unmount unsubscribes once without notifying the consumer", async () => {
    const fake = createClient();
    useMarketDataStore.setState({ marketStreamClient: fake.client });
    const changes: boolean[] = [];

    const { unmount } = renderHook(() =>
      useHyperliquidWs({
        subscription: { channel: "trades", symbol: "BTC" },
        onConnectionChange: (connected) => {
          changes.push(connected);
        },
      }),
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(fake.subscribeCalls()).toBe(1);

    unmount();

    expect(fake.unsubscribeCalls()).toBe(1);
    expect(changes).toEqual([]);
  });

  test("an active subscription change keeps connection status without a false event", async () => {
    const fake = createClient();
    useMarketDataStore.setState({ marketStreamClient: fake.client });
    const changes: boolean[] = [];
    const subscriptions = {
      BTC: { channel: "trades" as const, symbol: "BTC" },
      ETH: { channel: "trades" as const, symbol: "ETH" },
    };

    const initialProps: { symbol: keyof typeof subscriptions } = { symbol: "BTC" };
    const { rerender } = renderHook(
      ({ symbol }: { symbol: keyof typeof subscriptions }) =>
        useHyperliquidWs({
          subscription: subscriptions[symbol],
          onConnectionChange: (connected) => {
            changes.push(connected);
          },
        }),
      { initialProps },
    );
    await act(async () => {
      await Promise.resolve();
    });
    act(() => {
      fake.callbacks()?.onConnectionChange?.(true);
    });
    expect(changes).toEqual([true]);

    rerender({ symbol: "ETH" });
    await act(async () => {
      await Promise.resolve();
    });

    expect(fake.unsubscribeCalls()).toBe(1);
    expect(changes).toEqual([true]);
  });
});
