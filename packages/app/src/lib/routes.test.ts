/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { AUTH_CALLBACK_PATH, DEFAULT_INSTRUMENT_PATH, isBootstrapSkipPath } from "./route-registry";
import { PRELOAD_PREFIXES, ROUTE_MANIFEST, preloadPrefixFor } from "./route-manifest";

describe("preload prefixes", () => {
  test("/alerts is preloaded", () => {
    // The prefix is derived from the manifest entry: deleting that entry leaves
    // `/alerts` with no parent chunk, which this assertion reports.
    expect(PRELOAD_PREFIXES).toContainEqual({ prefix: "/alerts", page: "alerts" });
    expect(preloadPrefixFor("/alerts")).toEqual({ prefix: "/alerts", page: "alerts" });
  });

  test("/search is preloaded with a title and no nav item", () => {
    expect(PRELOAD_PREFIXES).toContainEqual({ prefix: "/search", page: "search" });
    expect(preloadPrefixFor("/search")).toEqual({ prefix: "/search", page: "search" });
    const search = ROUTE_MANIFEST.find((entry) => entry.path === "/search");
    expect(search?.page).toBe("search");
    expect(search?.title).toBe("Search");
    expect(search?.navLabel).toBeUndefined();
    expect(search?.navIcon).toBeUndefined();
  });

  test("the longest matching prefix wins", () => {
    expect(preloadPrefixFor("/whales/0xabc")).toEqual({
      prefix: "/whales/",
      page: "whale-detail",
    });
    expect(preloadPrefixFor("/whales")).toEqual({ prefix: "/whales", page: "whales" });
    expect(preloadPrefixFor(DEFAULT_INSTRUMENT_PATH)).toEqual({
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

describe("bootstrap-skip paths", () => {
  test("the match is exact, so nested paths still restore the session", () => {
    expect(isBootstrapSkipPath("/alerts/1")).toBe(false);
    expect(isBootstrapSkipPath("/")).toBe(false);
    expect(isBootstrapSkipPath(`${AUTH_CALLBACK_PATH}?code=test`)).toBe(false);
  });
});
