/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import {
  AUTH_CALLBACK_PATH,
  BOOTSTRAP_SKIP_PATHS,
  DEFAULT_INSTRUMENT_PATH,
  LOGIN_PATH,
  isBootstrapSkipPath,
  redirectTargetFor,
} from "./route-registry";
import { PRELOAD_PREFIXES, ROUTE_MANIFEST, preloadPrefixFor } from "./route-manifest";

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

describe("route registry", () => {
  test("the manifest reads its paths and redirect from the registry", () => {
    const login = ROUTE_MANIFEST.find((entry) => entry.page === "login");
    const callback = ROUTE_MANIFEST.find((entry) => entry.page === "auth-callback");
    const trade = ROUTE_MANIFEST.find((entry) => entry.path === "/trade");

    expect(login?.path).toBe(LOGIN_PATH);
    expect(callback?.path).toBe(AUTH_CALLBACK_PATH);
    expect(trade?.redirectTo).toBe(DEFAULT_INSTRUMENT_PATH);
    expect(redirectTargetFor("/trade")).toBe(DEFAULT_INSTRUMENT_PATH);
  });
});

describe("bootstrap-skip paths", () => {
  test("login and the callback skip the boot session restore", () => {
    expect(BOOTSTRAP_SKIP_PATHS).toEqual([LOGIN_PATH, AUTH_CALLBACK_PATH]);
    for (const path of BOOTSTRAP_SKIP_PATHS) expect(isBootstrapSkipPath(path)).toBe(true);
    expect(isBootstrapSkipPath("/alerts")).toBe(false);
  });

  test("the match is exact, so nested paths still restore the session", () => {
    expect(isBootstrapSkipPath("/alerts/1")).toBe(false);
    expect(isBootstrapSkipPath("/")).toBe(false);
    expect(isBootstrapSkipPath(`${LOGIN_PATH}?next=/trade`)).toBe(false);
  });
});
