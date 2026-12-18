/// <reference types="bun-types" />
import { describe, expect, mock, test } from "bun:test";

import { createVisibleCtxRetainer, visibleCoinsKey } from "./use-visible-asset-ctx";

describe("visibleCoinsKey", () => {
  test("is stable across calls and across a fresh array with the same coins", () => {
    expect(visibleCoinsKey(["A", "B"])).toBe(visibleCoinsKey(["A", "B"]));
  });

  test("is order-sensitive: reordering changes the key", () => {
    expect(visibleCoinsKey(["A", "B"])).not.toBe(visibleCoinsKey(["B", "A"]));
  });

  test("collapses duplicates deterministically", () => {
    expect(visibleCoinsKey(["A", "A", "B"])).toBe(visibleCoinsKey(["A", "B"]));
    expect(visibleCoinsKey(["B", "A", "B"])).toBe(visibleCoinsKey(["B", "A"]));
  });

  test("the empty list maps to the empty key and stays stable", () => {
    expect(visibleCoinsKey([])).toBe("");
    expect(visibleCoinsKey([])).toBe(visibleCoinsKey([]));
  });
});

const createHarness = (snapshots: readonly string[] = []) => {
  const retained: string[] = [];
  const released: string[] = [];
  const pending = new Set<() => void>();
  const store = new Set(snapshots);
  const retain = mock((coin: string) => {
    retained.push(coin);
    return () => {
      released.push(coin);
    };
  });
  const schedule = mock((run: () => void) => {
    pending.add(run);
    return () => {
      pending.delete(run);
    };
  });
  const retainer = createVisibleCtxRetainer({
    retain,
    hasSnapshot: (coin) => store.has(coin),
    schedule,
  });
  const flush = (): void => {
    const runs = [...pending];
    pending.clear();
    for (const run of runs) run();
  };
  return { retainer, retain, schedule, pending, flush, retained, released, store };
};

describe("createVisibleCtxRetainer", () => {
  test("defers subscriptions until the scheduled idle pass runs", () => {
    const h = createHarness();

    h.retainer.setVisible(["A", "B"]);

    expect(h.retain).not.toHaveBeenCalled();
    expect(h.schedule).toHaveBeenCalledTimes(1);

    h.flush();

    expect(h.retained).toEqual(["A", "B"]);
  });

  test("coalesces window moves and reconciles the latest visible window once", () => {
    const h = createHarness();

    h.retainer.setVisible(["A", "B"]);
    h.retainer.setVisible(["B", "C"]);
    expect(h.schedule).toHaveBeenCalledTimes(1);

    h.flush();

    expect(h.retained).toEqual(["B", "C"]);
  });

  test("releases dropped coins while keeping coins that stay visible", () => {
    const h = createHarness();
    h.retainer.setVisible(["A", "B"]);
    h.flush();

    h.retainer.setVisible(["B", "C"]);
    h.flush();

    expect(h.released).toEqual(["A"]);
    expect(h.retained).toEqual(["A", "B", "C"]);
    expect(h.retain).toHaveBeenCalledTimes(3);
  });

  test("skips coins whose snapshot is already in the store", () => {
    const h = createHarness(["A"]);

    h.retainer.setVisible(["A", "B"]);
    h.flush();

    expect(h.retained).toEqual(["B"]);
  });

  test("clearing the window cancels pending idle work and releases live retains", () => {
    const h = createHarness();
    h.retainer.setVisible(["A"]);
    h.retainer.setVisible([]);

    expect(h.pending.size).toBe(0);
    expect(h.retain).not.toHaveBeenCalled();

    h.retainer.setVisible(["B"]);
    h.flush();
    h.retainer.setVisible([]);

    expect(h.released).toEqual(["B"]);
  });

  test("dispose is idempotent and ignores later window updates", () => {
    const h = createHarness();
    h.retainer.setVisible(["A"]);
    h.flush();

    h.retainer.dispose();
    h.retainer.dispose();
    h.retainer.setVisible(["B"]);

    expect(h.released).toEqual(["A"]);
    expect(h.pending.size).toBe(0);
  });
});
