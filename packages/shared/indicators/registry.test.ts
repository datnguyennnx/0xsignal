/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { AVAILABLE_INDICATORS } from "./config";
import { INDICATOR_TYPE } from "./constants";

const TYPE_IDS = Object.values(INDICATOR_TYPE);

describe("indicator registry", () => {
  test("no duplicate ids across the catalog", () => {
    const ids = AVAILABLE_INDICATORS.map((indicator) => indicator.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(TYPE_IDS.length);
  });
});
