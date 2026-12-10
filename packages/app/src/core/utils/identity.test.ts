/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { isRecord, walletKey } from "./identity";

describe("walletKey", () => {
  test("lower-cases an address", () => {
    expect(walletKey("0xAbCdEf")).toBe("0xabcdef");
  });

  test("strips surrounding whitespace", () => {
    expect(walletKey("  0xAbC  ")).toBe("0xabc");
  });

  test("keeps the empty address empty", () => {
    expect(walletKey("")).toBe("");
    expect(walletKey("   ")).toBe("");
  });
});

describe("isRecord", () => {
  test("accepts a plain object", () => {
    expect(isRecord({ data: 1 })).toBe(true);
  });

  test("rejects null, primitives and arrays", () => {
    expect(isRecord(null)).toBe(false);
    expect(isRecord(1)).toBe(false);
    expect(isRecord("x")).toBe(false);
    expect(isRecord([])).toBe(false);
  });
});
