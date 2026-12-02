/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { isUserFundingEnabled } from "./use-user-funding";

const ADDRESS = `0x${"a".repeat(40)}`;

describe("isUserFundingEnabled", () => {
  test("is enabled only for a non-empty address while signed in and allowed", () => {
    expect(isUserFundingEnabled(ADDRESS, true, true)).toBe(true);
    expect(isUserFundingEnabled(ADDRESS, false, true)).toBe(false);
  });

  test("does not fetch before sign-in", () => {
    expect(isUserFundingEnabled(ADDRESS, true, false)).toBe(false);
  });

  test("treats a missing or empty address as disabled", () => {
    expect(isUserFundingEnabled(undefined, true, true)).toBe(false);
    expect(isUserFundingEnabled("", true, true)).toBe(false);
  });
});
