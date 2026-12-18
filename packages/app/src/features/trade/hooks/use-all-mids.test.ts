/// <reference types="bun-types" />
import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from "bun:test";

import type { MarketStreamPort } from "@/core/market-stream-port";
import * as marketDataStore from "@/stores/use-market-data-store";

const { acquireAllMidsConsumer } = await import("./use-hyperliquid-ws");
const { retainAllMids } = await import("./use-all-mids");

type Cleanup = () => void;

const cleanups: Cleanup[] = [];

let cancelMidsFlushSpy: Mock<typeof marketDataStore.cancelMidsFlush>;

/** One unsubscribe: claim a consumer, keep its cleanup for teardown. */
const acquire = (): Cleanup => {
  const cleanup = acquireAllMidsConsumer();
  cleanups.push(cleanup);
  return cleanup;
};

beforeEach(() => {
  // The hook's default cancel target is the store export, so spying on it
  // asserts the real call without replacing the store module.
  cancelMidsFlushSpy = spyOn(marketDataStore, "cancelMidsFlush");
});

afterEach(() => {
  // Keep the module-level count at zero even when an assertion fails early.
  for (const cleanup of cleanups.splice(0)) cleanup();
  cancelMidsFlushSpy.mockRestore();
});

const cancelCalls = (): number => cancelMidsFlushSpy.mock.calls.length;

describe("allMids consumer cleanup", () => {
  test("the last unsubscribe cancels the pending mids frame exactly once", () => {
    acquire()();

    expect(cancelCalls()).toBe(1);
  });

  test("does not cancel while another allMids consumer is still subscribed", () => {
    const first = acquire();
    const second = acquire();

    first();

    expect(cancelCalls()).toBe(0);

    second();

    expect(cancelCalls()).toBe(1);
  });

  test("a second cleanup from the same subscription is safe and does not cancel again", () => {
    const cleanup = acquire();
    cleanup();

    expect(() => {
      cleanup();
    }).not.toThrow();
    expect(cancelCalls()).toBe(1);
  });

  test("a stale cleanup does not cancel a claim made by a newer subscription", () => {
    const previous = acquire();
    acquire();

    previous();
    previous();

    expect(cancelCalls()).toBe(0);
  });
});

describe("retainAllMids", () => {
  const fakeClient = (): {
    client: MarketStreamPort;
    subscribeCalls: () => number;
    unsubscribeCalls: () => number;
  } => {
    let subscribes = 0;
    let unsubscribes = 0;
    const client: MarketStreamPort = {
      subscribe: () => {
        subscribes += 1;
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
    };
  };

  const retain = (client: MarketStreamPort): Cleanup => {
    const cleanup = retainAllMids(client);
    cleanups.push(cleanup);
    return cleanup;
  };

  test("shares one stream subscription across consumers until the last cleanup", async () => {
    const fake = fakeClient();
    const first = retain(fake.client);
    const second = retain(fake.client);

    expect(fake.subscribeCalls()).toBe(1);

    first();
    expect(fake.unsubscribeCalls()).toBe(0);

    second();
    await Promise.resolve();

    expect(fake.unsubscribeCalls()).toBe(1);
    expect(cancelCalls()).toBe(1);
  });

  test("a cleanup is idempotent and a null client is a no-op", () => {
    const fake = fakeClient();
    const release = retain(fake.client);

    release();
    release();

    expect(() => retainAllMids(null)()).not.toThrow();
  });
});
