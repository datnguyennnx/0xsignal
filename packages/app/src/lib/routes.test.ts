/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import {
  AUTH_EXEMPT_PATHS,
  PRELOAD_PREFIXES,
  ROUTE_MANIFEST,
  isAuthExemptPath,
  preloadPrefixFor,
} from "./route-manifest";

describe("preload prefixes", () => {
  test("/alerts is preloaded", () => {
    // The prefix is derived from the manifest entry: deleting that entry leaves
    // `/alerts` with no parent chunk, which this assertion reports.
    expect(PRELOAD_PREFIXES).toContainEqual({ prefix: "/alerts", page: "alerts" });
    expect(preloadPrefixFor("/alerts")).toEqual({ prefix: "/alerts", page: "alerts" });
  });

  test("the longest matching prefix wins", () => {
    expect(preloadPrefixFor("/whales/0xabc")).toEqual({
      prefix: "/whales/",
      page: "whale-detail",
    });
    expect(preloadPrefixFor("/whales")).toEqual({ prefix: "/whales", page: "whales" });
    expect(preloadPrefixFor("/trade/BTC")).toEqual({
      prefix: "/trade/",
      page: "asset-detail",
    });
  });

  test("a redirect-only path and an unknown path get no hint", () => {
    expect(preloadPrefixFor("/trade")).toBeUndefined();
    expect(preloadPrefixFor("/missing")).toBeUndefined();
  });

  test("every page route is reachable from a prefix", () => {
    for (const entry of ROUTE_MANIFEST) {
      if (entry.redirectTo !== undefined || !entry.path.startsWith("/")) continue;
      expect(preloadPrefixFor(entry.path)).toBeDefined();
    }
  });
});

describe("auth-exempt paths", () => {
  test("login, callback and alerts skip the session check", () => {
    expect(AUTH_EXEMPT_PATHS).toEqual(["/login", "/auth/callback", "/alerts"]);
    for (const path of AUTH_EXEMPT_PATHS) expect(isAuthExemptPath(path)).toBe(true);
  });

  test("the match is exact, so nested paths still require a session", () => {
    expect(isAuthExemptPath("/alerts/1")).toBe(false);
    expect(isAuthExemptPath("/")).toBe(false);
    expect(isAuthExemptPath("/login?next=/trade")).toBe(false);
  });
});
