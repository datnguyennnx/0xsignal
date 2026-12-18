import { describe, expect, test } from "bun:test";
import type { WsMarketSubscription } from "@0xsignal/shared";
import {
  createDirectMarketStream,
  type DirectMarketSink,
  type MarketStreamCallbacks,
} from "./hl-stream";
import type { DirectCandleParams, DirectL2BookParams } from "./hl-wire";

interface SinkRecorder {
  bookOpens: DirectL2BookParams[];
  bookUnsubscribes: string[];
  bookErrors: Array<(error: Error) => void>;
  bookListeners: Array<(event: unknown) => void>;
  candleOpens: DirectCandleParams[];
  candleListeners: Map<string, (event: unknown) => void>;
}

const createSink = (
  options: { rejectOpen?: boolean } = {},
): { sink: DirectMarketSink; calls: SinkRecorder } => {
  const calls: SinkRecorder = {
    bookOpens: [],
    bookUnsubscribes: [],
    bookErrors: [],
    bookListeners: [],
    candleOpens: [],
    candleListeners: new Map(),
  };
  let rejectOpen = options.rejectOpen === true;

  const sink: DirectMarketSink = {
    allMids: () => Promise.resolve({ unsubscribe: () => Promise.resolve() }),
    l2Book: (params, listener, onError) => {
      calls.bookOpens.push(params);
      calls.bookErrors.push(onError);
      calls.bookListeners.push(listener);
      if (rejectOpen) {
        rejectOpen = false;
        return Promise.reject(new Error("direct blocked"));
      }
      return Promise.resolve({
        unsubscribe: () => {
          calls.bookUnsubscribes.push(params.coin);
          return Promise.resolve();
        },
      });
    },
    candle: (params, listener) => {
      calls.candleOpens.push(params);
      calls.candleListeners.set(`${params.coin}:${params.interval}`, listener);
      return Promise.resolve({ unsubscribe: () => Promise.resolve() });
    },
    trades: () => Promise.resolve({ unsubscribe: () => Promise.resolve() }),
  };
  return { sink, calls };
};

const quiet = (): MarketStreamCallbacks => ({ onMessage: () => {} });

const flush = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

const bookSubscription: WsMarketSubscription = {
  channel: "l2Book",
  symbol: "ETH",
  nSigFigs: 5,
};

describe("direct subscription registry", () => {
  test("a second registration shares one upstream and the last release closes it", async () => {
    const { sink, calls } = createSink();
    const direct = createDirectMarketStream(sink);

    const first = await direct.subscribe(bookSubscription, "ETH", quiet());
    const second = await direct.subscribe(bookSubscription, "ETH", quiet());

    expect(calls.bookOpens).toEqual([{ coin: "ETH", nSigFigs: 5 }]);
    expect(direct.size()).toBe(1);

    first.unsubscribe();
    expect(calls.bookUnsubscribes).toEqual([]);
    expect(direct.size()).toBe(1);

    second.unsubscribe();
    expect(calls.bookUnsubscribes).toEqual(["ETH"]);
    expect(direct.size()).toBe(0);
  });

  test("a registration after the last release opens a fresh upstream", async () => {
    const { sink, calls } = createSink();
    const direct = createDirectMarketStream(sink);

    const handle = await direct.subscribe(bookSubscription, "ETH", quiet());
    handle.unsubscribe();

    const reopened = await direct.subscribe(bookSubscription, "ETH", quiet());

    expect(calls.bookOpens).toHaveLength(2);
    expect(direct.size()).toBe(1);

    reopened.unsubscribe();
    expect(calls.bookUnsubscribes).toEqual(["ETH", "ETH"]);
  });

  test("a failed open removes the entry and the next subscribe retries upstream", async () => {
    const { sink, calls } = createSink({ rejectOpen: true });
    const direct = createDirectMarketStream(sink);
    const failures: Error[] = [];

    const rejected = await direct
      .subscribe(bookSubscription, "ETH", {
        onMessage: () => {},
        onError: (error) => failures.push(error),
      })
      .then(
        () => null,
        (error: unknown) => error,
      );

    expect(rejected).toBeInstanceOf(Error);
    expect((rejected as Error).message).toBe("direct blocked");

    expect(direct.size()).toBe(0);
    expect(failures.map((error) => error.message)).toEqual(["direct blocked"]);

    const retried = await direct.subscribe(bookSubscription, "ETH", quiet());

    expect(calls.bookOpens).toHaveLength(2);
    expect(direct.size()).toBe(1);
    retried.unsubscribe();
  });

  test("a live drop re-subscribes every registration on the fallback", async () => {
    const { sink, calls } = createSink();
    const fallbacks: Array<{
      subscription: WsMarketSubscription;
      callbacks: MarketStreamCallbacks;
    }> = [];
    const direct = createDirectMarketStream(sink, {
      fallback: (subscription, callbacks) => {
        fallbacks.push({ subscription, callbacks });
        return Promise.resolve({ unsubscribe: () => {} });
      },
    });
    const received: unknown[] = [];

    const first = await direct.subscribe(bookSubscription, "ETH", quiet());
    const second = await direct.subscribe(bookSubscription, "ETH", {
      onMessage: (data) => received.push(data),
    });

    const failLive = calls.bookErrors[0];
    expect(failLive).toBeDefined();
    failLive?.(new Error("socket dropped"));
    await flush();

    expect(fallbacks).toHaveLength(2);
    expect(fallbacks[0]?.subscription).toEqual(bookSubscription);
    expect(fallbacks[0]?.subscription.symbol).toBe("ETH");
    expect(direct.size()).toBe(1);

    fallbacks[1]?.callbacks.onMessage({ type: "snapshot", levels: [[], []] }, "l2Book", {
      coin: "ETH",
    });

    expect(received).toEqual([{ type: "snapshot", levels: [[], []] }]);

    first.unsubscribe();
    second.unsubscribe();
    expect(direct.size()).toBe(0);
  });

  test("one frame is converted once and fanned out to registrations in order", async () => {
    const { sink, calls } = createSink();
    const direct = createDirectMarketStream(sink);
    const order: string[] = [];
    const received: unknown[] = [];
    const levels = [[{ px: "1", sz: "2", n: 1 }], []];

    const first = await direct.subscribe(bookSubscription, "ETH", {
      onMessage: (data) => {
        order.push("first");
        received.push(data);
      },
    });
    const second = await direct.subscribe(bookSubscription, "ETH", {
      onMessage: (data) => {
        order.push("second");
        received.push(data);
      },
    });

    expect(calls.bookOpens).toHaveLength(1);
    calls.bookListeners[0]?.({ coin: "ETH", levels, time: 9 });

    expect(order).toEqual(["first", "second"]);
    expect(received[0]).toEqual({ type: "snapshot", levels, time: 9 });
    expect(received[0]).toBe(received[1]);

    first.unsubscribe();
    second.unsubscribe();
  });

  test("registrations are separated by channel, coin, interval, and precision", async () => {
    const { sink, calls } = createSink();
    const direct = createDirectMarketStream(sink);
    const messages: string[] = [];
    const record = (label: string) => ({
      onMessage: (data: unknown, channel: string) => {
        messages.push(`${label}:${channel}:${Array.isArray(data) ? "array" : "object"}`);
      },
    });

    const candleOne = await direct.subscribe(
      { channel: "candle", symbol: "BTC", interval: "1m" },
      "BTC",
      record("btc-1m"),
    );
    const candleFive = await direct.subscribe(
      { channel: "candle", symbol: "BTC", interval: "5m" },
      "BTC",
      record("btc-5m"),
    );
    const btcBook = await direct.subscribe(
      { channel: "l2Book", symbol: "BTC", nSigFigs: 5 },
      "BTC",
      record("btc-book"),
    );
    const ethBook = await direct.subscribe(
      { channel: "l2Book", symbol: "ETH", nSigFigs: 5 },
      "ETH",
      record("eth-book"),
    );

    expect(calls.candleOpens).toEqual([
      { coin: "BTC", interval: "1m" },
      { coin: "BTC", interval: "5m" },
    ]);
    expect(calls.bookOpens.map((params) => params.coin)).toEqual(["BTC", "ETH"]);

    calls.candleListeners.get("BTC:1m")?.([{ t: 1, o: "1", h: "3", l: "0.5", c: "2", v: "4" }]);
    calls.bookListeners[0]?.({ coin: "BTC", levels: [[], []], time: 1 });

    expect(messages).toEqual(["btc-1m:candle:array", "btc-book:l2Book:object"]);

    candleOne.unsubscribe();
    candleFive.unsubscribe();
    btcBook.unsubscribe();
    ethBook.unsubscribe();
  });
});
