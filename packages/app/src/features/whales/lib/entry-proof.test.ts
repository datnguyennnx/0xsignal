/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import type { HistoricalOrderEntry, OpenOrder, UserFill } from "@0xsignal/shared";

import { assignOrderRowKeys, entryMarkers, filterOrdersForCurrentSide } from "./entry-proof";

const order = (overrides: Partial<OpenOrder> = {}): OpenOrder => ({
  coin: "BTC",
  side: "B",
  sz: "1",
  limitPx: "100",
  oid: 1,
  timestamp: 1_700_000_000_000,
  ...overrides,
});

const historyEntry = (overrides: Partial<HistoricalOrderEntry> = {}): HistoricalOrderEntry => ({
  order: order(),
  status: "filled",
  statusTimestamp: 1_700_000_100_000,
  ...overrides,
});

const fill = (overrides: Partial<UserFill> = {}): UserFill => ({
  coin: "BTC",
  side: "B",
  dir: "Open Long",
  sz: "1",
  px: "100",
  fee: "0",
  hash: "0xabc",
  oid: 1,
  tid: 1,
  time: 1_700_000_000_000,
  ...overrides,
});

const DEFAULT_BASE = "1-filled-1700000100000";

describe("assignOrderRowKeys", () => {
  test("collapses the duplicate 622717223592 canceled snapshot", () => {
    const duplicate = historyEntry({
      order: order({ oid: 622_717_223_592 }),
      status: "canceled",
      statusTimestamp: 1_796_269_380_461,
    });

    expect(assignOrderRowKeys([duplicate, duplicate])).toEqual([
      "622717223592-canceled-1796269380461",
      "622717223592-canceled-1796269380461",
    ]);
  });

  test("suffixes differing payloads and reuses each payload's key", () => {
    const first = historyEntry({ order: order({ limitPx: "100" }) });
    const second = historyEntry({ order: order({ limitPx: "101" }) });
    const third = historyEntry({ order: order({ limitPx: "102" }) });

    expect(assignOrderRowKeys([first, second, first, third, second])).toEqual([
      DEFAULT_BASE,
      `${DEFAULT_BASE}#2`,
      DEFAULT_BASE,
      `${DEFAULT_BASE}#3`,
      `${DEFAULT_BASE}#2`,
    ]);
  });

  test("a duplicate payload shares a key without consuming a suffix", () => {
    const first = historyEntry({ order: order({ limitPx: "100" }) });
    const second = historyEntry({ order: order({ limitPx: "101" }) });

    expect(assignOrderRowKeys([first, first, second])).toEqual([
      DEFAULT_BASE,
      DEFAULT_BASE,
      `${DEFAULT_BASE}#2`,
    ]);
  });
});

describe("filterOrdersForCurrentSide", () => {
  const buy = historyEntry({ order: order({ oid: 1, side: "B" }) });
  const sell = historyEntry({ order: order({ oid: 2, side: "A" }) });

  test("maps buys to long and sells to short", () => {
    expect(filterOrdersForCurrentSide([buy, sell], "long", true)).toEqual([buy]);
    expect(filterOrdersForCurrentSide([buy, sell], "short", true)).toEqual([sell]);
  });

  test("returns the full list when focus is off", () => {
    expect(filterOrdersForCurrentSide([sell, buy], "short", false)).toEqual([sell, buy]);
  });

  test("returns the full list when there is no current side", () => {
    expect(filterOrdersForCurrentSide([buy, sell], null, true)).toEqual([buy, sell]);
  });

  test("keeps the input order of the matching side", () => {
    const entries = [sell, buy, sell, buy];

    expect(filterOrdersForCurrentSide(entries, "short", true)).toEqual([sell, sell]);
  });
});

describe("entryMarkers", () => {
  test("drops closing fills", () => {
    const markers = entryMarkers([
      fill({ dir: "Close Long", tid: 1 }),
      fill({ dir: "Close Short", tid: 2 }),
    ]);

    expect(markers).toEqual([]);
  });

  test("maps Open Long and Open Short to their side at the fill price and time", () => {
    const markers = entryMarkers([
      fill({ dir: "Open Short", side: "A", px: "2500", tid: 7, time: 123 }),
      fill({ dir: "Open Long", side: "B", px: "101.5", tid: 8, time: 124 }),
    ]);

    expect(markers).toEqual([
      { id: "7", coin: "BTC", side: "short", price: 2_500, time: 123, dir: "Open Short" },
      { id: "8", coin: "BTC", side: "long", price: 101.5, time: 124, dir: "Open Long" },
    ]);
  });

  test("dedupes fills by tid", () => {
    const markers = entryMarkers([fill({ tid: 9, time: 1 }), fill({ tid: 9, time: 2, px: "101" })]);

    expect(markers).toHaveLength(1);
  });

  test("keeps the newest 500 fills before mapping", () => {
    const fills = Array.from({ length: 600 }, (_, index) =>
      fill({ tid: index + 1, time: 1_000 + index }),
    );

    const markers = entryMarkers(fills);

    expect(markers).toHaveLength(500);
    expect(markers[0]?.time).toBe(1_100);
    expect(markers.at(-1)?.time).toBe(1_599);
  });

  test("filters by coin using the canonical equality key", () => {
    const markers = entryMarkers(
      [fill({ coin: "BTC", tid: 1 }), fill({ coin: "ETH", tid: 2 })],
      "btc",
    );

    expect(markers.map((marker) => marker.coin)).toEqual(["BTC"]);
  });

  test("sorts deterministically regardless of input order", () => {
    const rows = [fill({ tid: 1, time: 5 }), fill({ tid: 2, time: 1 }), fill({ tid: 3, time: 3 })];

    const forward = entryMarkers(rows);
    const reversed = entryMarkers([...rows].reverse());

    expect(reversed).toEqual(forward);
    expect(forward.map((marker) => marker.time)).toEqual([1, 3, 5]);
  });
});
