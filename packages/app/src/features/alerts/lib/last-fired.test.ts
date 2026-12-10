/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { buildLastFiredByRule } from "./last-fired";

function firing(ruleId: string, firedAt: string) {
  return { ruleId, firedAt };
}

describe("buildLastFiredByRule", () => {
  test("returns an empty map for no deliveries", () => {
    expect(buildLastFiredByRule([]).size).toBe(0);
  });

  test("maps one firing to its rule", () => {
    const map = buildLastFiredByRule([firing("r1", "2026-01-01T00:00:00Z")]);

    expect([...map]).toEqual([["r1", "2026-01-01T00:00:00Z"]]);
  });

  test("keeps the first delivery seen for a rule that fired several times", () => {
    const deliveries = [
      firing("r1", "2026-01-03T00:00:00Z"),
      firing("r1", "2026-01-02T00:00:00Z"),
      firing("r1", "2026-01-01T00:00:00Z"),
    ];

    expect(buildLastFiredByRule(deliveries).get("r1")).toBe("2026-01-03T00:00:00Z");
  });

  test("maps each rule to its own first firing", () => {
    const map = buildLastFiredByRule([
      firing("r1", "2026-01-03T00:00:00Z"),
      firing("r2", "2026-01-04T00:00:00Z"),
      firing("r1", "2026-01-01T00:00:00Z"),
    ]);

    expect([...map]).toEqual([
      ["r1", "2026-01-03T00:00:00Z"],
      ["r2", "2026-01-04T00:00:00Z"],
    ]);
  });

  test("collapses equal timestamps for one rule to a single entry", () => {
    const map = buildLastFiredByRule([
      firing("r1", "2026-01-03T00:00:00Z"),
      firing("r1", "2026-01-03T00:00:00Z"),
    ]);

    expect(map.size).toBe(1);
    expect(map.get("r1")).toBe("2026-01-03T00:00:00Z");
  });
});
