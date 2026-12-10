import { describe, expect, test } from "bun:test";

import type { ApiRule } from "@/services/api/alerts";

import { selectAlertLevels } from "./use-alert-levels";

const priceSubject = (symbol: string): `price:${string}` => `price:${symbol}`;

interface PriceRuleOptions {
  id: string;
  symbol: string;
  value: number;
  enabled?: boolean;
}

function priceRule({ id, symbol, value, enabled = true }: PriceRuleOptions): ApiRule {
  const summary = `${symbol} crosses ${value}`;
  return {
    id,
    createdAt: "2026-01-01T00:00:00.000Z",
    v: 1,
    kind: "price",
    name: summary,
    for_seconds: 0,
    cooldown_seconds: 0,
    once: true,
    targets: ["inapp"],
    severity: "warn",
    summary,
    enabled,
    expires_at: null,
    condition: { subject: priceSubject(symbol), op: "cross", value },
  };
}

function calendarRule(id: string, currency: string): ApiRule {
  return {
    id,
    createdAt: "2026-01-01T00:00:00.000Z",
    v: 1,
    kind: "calendar",
    name: `${currency} event`,
    for_seconds: 0,
    cooldown_seconds: 0,
    once: true,
    targets: ["inapp"],
    severity: "warn",
    summary: `${currency} event`,
    enabled: true,
    expires_at: null,
    condition: { subject: `calendar:${currency}`, impactMin: "high", leadMinutes: 15 },
  };
}

describe("selectAlertLevels", () => {
  test("no alerts yields no levels", () => {
    expect(selectAlertLevels(undefined, "BTC")).toEqual([]);
    expect(selectAlertLevels([], "BTC")).toEqual([]);
  });

  test("maps one rule to its level", () => {
    const rule = priceRule({ id: "a", symbol: "BTC", value: 100_000 });

    expect(selectAlertLevels([rule], "BTC")).toEqual([
      { price: 100_000, severity: "warn", label: rule.summary },
    ]);
  });

  test("keeps every level for the symbol in source order", () => {
    const high = priceRule({ id: "a", symbol: "BTC", value: 100_000 });
    const low = priceRule({ id: "b", symbol: "BTC", value: 90_000 });

    expect(selectAlertLevels([high, low], "BTC").map((level) => level.price)).toEqual([
      100_000, 90_000,
    ]);
  });

  test("collapses levels that repeat a price", () => {
    const first = priceRule({ id: "a", symbol: "BTC", value: 100_000 });
    const duplicate = priceRule({ id: "b", symbol: "BTC", value: 100_000 });

    expect(selectAlertLevels([first, duplicate], "BTC")).toEqual([
      { price: 100_000, severity: "warn", label: first.summary },
    ]);
  });

  test("drops a rule for a different symbol", () => {
    const eth = priceRule({ id: "a", symbol: "ETH", value: 3_000 });

    expect(selectAlertLevels([eth], "BTC")).toEqual([]);
  });

  test("matches the symbol case-insensitively and ignores disabled or non-price rules", () => {
    const lower = priceRule({ id: "a", symbol: "btc", value: 100_000 });
    const disabled = priceRule({ id: "b", symbol: "BTC", value: 95_000, enabled: false });
    const calendar = calendarRule("c", "USD");

    expect(
      selectAlertLevels([lower, disabled, calendar], "BTC").map((level) => level.price),
    ).toEqual([100_000]);
  });
});
