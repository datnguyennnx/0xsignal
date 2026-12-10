/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { MAX_SENTENCE_LENGTH, parseRule, parseRulePartial, sanitizeSentence } from "./rule-parser";

describe("price sentences", () => {
  test("reads a level from a notify sentence", () => {
    expect(parseRule("notify me when price BTC is above 42000")).toEqual({
      kind: "price",
      symbol: "BTC",
      op: "gte",
      value: 42000,
    });
  });

  test("reads a greater-than operator", () => {
    expect(parseRule("BTC > 42,000")).toEqual({
      kind: "price",
      symbol: "BTC",
      op: "gte",
      value: 42000,
    });
  });

  test("reads a break as an upside trigger", () => {
    expect(parseRule("btc breaks 42k")).toEqual({
      kind: "price",
      symbol: "BTC",
      op: "gte",
      value: 42000,
    });
  });

  test("reads a drop below", () => {
    expect(parseRule("alert me when eth drops below 2000")).toEqual({
      kind: "price",
      symbol: "ETH",
      op: "lte",
      value: 2000,
    });
  });

  test("reads goes under", () => {
    expect(parseRule("tell me when sol goes under 150")).toEqual({
      kind: "price",
      symbol: "SOL",
      op: "lte",
      value: 150,
    });
  });

  test("ignores trailing punctuation", () => {
    expect(parseRule("BTC > 42,000.")).toEqual({
      kind: "price",
      symbol: "BTC",
      op: "gte",
      value: 42000,
    });
  });
});

describe("number formats", () => {
  const cases: [string, number][] = [
    ["42,000", 42_000],
    ["42k", 42_000],
    ["1.5m", 1_500_000],
    ["0.5", 0.5],
  ];

  for (const [amount, value] of cases) {
    test(`reads ${amount}`, () => {
      expect(parseRule(`BTC above ${amount}`)).toEqual({
        kind: "price",
        symbol: "BTC",
        op: "gte",
        value,
      });
    });
  }
});

describe("rejects unclear input", () => {
  test("gibberish", () => {
    expect(parseRule("make me a sandwich")).toBeNull();
  });

  test("a level with no direction", () => {
    expect(parseRule("BTC 42000")).toBeNull();
  });

  test("conflicting directions", () => {
    expect(parseRule("BTC above 42000 and below 40000")).toBeNull();
  });

  test("two candidate symbols", () => {
    expect(parseRule("BTC and ETH above 42000")).toBeNull();
  });

  test("no symbol", () => {
    expect(parseRule("price is above 42000")).toBeNull();
  });

  test("a symbol outside the allowed length", () => {
    expect(parseRule("TOOLONG above 10")).toBeNull();
  });

  test("empty input", () => {
    expect(parseRule("   ")).toBeNull();
  });

  test("a former event sentence stays unparsed", () => {
    expect(parseRule("15 min before CPI")).toBeNull();
    expect(parseRulePartial("15 min before CPI")).toEqual({});
  });
});

describe("partial parsing", () => {
  test("returns every resolved field of a full sentence", () => {
    expect(parseRulePartial("BTC above 100000")).toEqual({
      symbol: "BTC",
      operator: "above",
      value: 100000,
    });
  });

  test("returns a resolved symbol before the rest arrives", () => {
    expect(parseRulePartial("btc")).toEqual({ symbol: "BTC" });
  });

  test("returns nothing for unparseable chatter", () => {
    expect(parseRulePartial("make me a sandwich")).toEqual({});
  });

  test("ignores leading and trailing junk", () => {
    expect(parseRulePartial("  !!! BTC above 100000 ???  ")).toEqual({
      symbol: "BTC",
      operator: "above",
      value: 100000,
    });
  });

  test("clamps the sentence to the maximum length", () => {
    const padded = `BTC above 100000 ${"x".repeat(MAX_SENTENCE_LENGTH)}`;

    expect(parseRulePartial(padded)).toEqual({
      symbol: "BTC",
      operator: "above",
      value: 100000,
    });
    expect(sanitizeSentence("y".repeat(MAX_SENTENCE_LENGTH + 40))).toHaveLength(
      MAX_SENTENCE_LENGTH,
    );
  });

  test("strips control characters and separators before parsing", () => {
    expect(
      sanitizeSentence("\uFEFFBTC\u0000\u0001 above\u007F\u0080\u009F 100000\u2028\u2029"),
    ).toBe("BTC above 100000");
    expect(parseRulePartial("BTC\u0000above\u001F100000")).toEqual({
      symbol: "BTC",
      operator: "above",
      value: 100000,
    });
  });
});
