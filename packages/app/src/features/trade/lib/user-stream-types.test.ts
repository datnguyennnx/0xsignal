/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import type { UserFill } from "@0xsignal/shared";

import { mergeUserFills, mergeUserFillsBatch } from "./user-stream-types";

const MAX_MERGED_FILLS = 2000;

const fill = (tid: number, time: number): UserFill => ({
  coin: "BTC",
  side: "B",
  sz: "1",
  px: "100",
  fee: "0",
  hash: `0x${tid.toString(16).padStart(64, "0")}`,
  oid: tid,
  tid,
  time,
});

const tids = (fills: readonly UserFill[]): number[] => fills.map((entry) => entry.tid);

describe("mergeUserFills", () => {
  test("caps a large descending batch to the newest MAX_MERGED_FILLS fills", () => {
    const descending = Array.from({ length: 2500 }, (_, index) =>
      fill(2500 - index, 2_500 - index),
    );

    const merged = mergeUserFills(undefined, { data: descending, isSnapshot: true });

    expect(merged.length).toBe(MAX_MERGED_FILLS);
    expect(merged[0]?.tid).toBe(2500);
    expect(merged.at(-1)?.tid).toBe(2500 - MAX_MERGED_FILLS + 1);
  });

  test("sorts an unsorted incoming batch newest-first on the update path", () => {
    const merged = mergeUserFills([], {
      data: [fill(1, 100), fill(3, 300), fill(2, 200)],
      isSnapshot: false,
    });

    expect(tids(merged)).toEqual([3, 2, 1]);
  });

  test("de-duplicates a tid that arrives again in a later batch", () => {
    const current = [fill(1, 100)];

    const merged = mergeUserFills(current, {
      data: [fill(2, 200), fill(1, 100)],
      isSnapshot: false,
    });

    expect(tids(merged)).toEqual([2, 1]);
  });

  test("caps a snapshot to the newest MAX_MERGED_FILLS fills", () => {
    const current = [fill(1, 1), fill(2, 2)];
    const snapshot = Array.from({ length: 2500 }, (_, index) => fill(index + 1, 1_000 + index));

    const merged = mergeUserFills(current, { data: snapshot, isSnapshot: true });

    expect(merged.length).toBe(MAX_MERGED_FILLS);
    expect(merged[0]?.tid).toBe(2500);
    expect(merged.at(-1)?.tid).toBe(2500 - MAX_MERGED_FILLS + 1);
  });

  test("keeps the old newest-first ordering when under the cap", () => {
    const current = [fill(4, 400), fill(3, 300), fill(1, 100)];

    const merged = mergeUserFills(current, { data: [fill(2, 200)], isSnapshot: false });
    expect(tids(merged)).toEqual([4, 3, 2, 1]);

    const tied = mergeUserFills([fill(1, 200)], { data: [fill(2, 200)], isSnapshot: false });
    expect(tids(tied)).toEqual([2, 1]);
  });

  test("ordered insert replaces an older duplicate and appends at the tail", () => {
    const current = [fill(4, 400), fill(2, 200)];

    expect(tids(mergeUserFills(current, { data: [fill(3, 300)], isSnapshot: false }))).toEqual([
      4, 3, 2,
    ]);

    const replaced = mergeUserFills(current, { data: [fill(2, 250)], isSnapshot: false });
    expect(tids(replaced)).toEqual([4, 2]);
    expect(replaced[1]?.time).toBe(250);

    expect(
      tids(mergeUserFills([fill(2, 200)], { data: [fill(1, 100)], isSnapshot: false })),
    ).toEqual([2, 1]);
  });

  test("drops a single fill older than the capped tail without reordering history", () => {
    const current = Array.from({ length: MAX_MERGED_FILLS }, (_, index) =>
      fill(MAX_MERGED_FILLS - index, 5_000 - index),
    );

    const merged = mergeUserFills(current, { data: [fill(9_999, 1)], isSnapshot: false });

    expect(merged.length).toBe(MAX_MERGED_FILLS);
    expect(tids(merged)).toEqual(tids(current));
    expect(merged).not.toBe(current);
  });
});

describe("mergeUserFillsBatch", () => {
  test("folds multiple updates in arrival order with later ties winning", () => {
    const merged = mergeUserFillsBatch(
      [fill(3, 150)],
      [
        { data: [fill(1, 200)], isSnapshot: false },
        { data: [fill(2, 200)], isSnapshot: false },
      ],
    );

    expect(tids(merged)).toEqual([2, 1, 3]);
  });

  test("a later snapshot replaces earlier queued frames and current state", () => {
    const merged = mergeUserFillsBatch(
      [fill(9, 900)],
      [
        { data: [fill(1, 100)], isSnapshot: true },
        { data: [fill(2, 200)], isSnapshot: false },
      ],
    );

    expect(tids(merged)).toEqual([2, 1]);
  });
});
