/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { MAX_SENTENCE_LENGTH, parseRulePartial, sanitizeSentence } from "./rule-parser";

describe("partial parsing", () => {
  test("a former event sentence stays unparsed", () => {
    expect(parseRulePartial("15 min before CPI")).toEqual({});
  });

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
