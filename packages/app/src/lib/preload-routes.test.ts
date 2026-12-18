/// <reference types="bun-types" />
import "../../test/setup";
import { afterEach, describe, expect, jest, test } from "bun:test";
import type { AnchorHTMLAttributes } from "react";
import { createElement } from "react";

import { mapToHLInterval } from "../core/utils/hyperliquid";
import { CHART_CANDLE_LIMIT } from "@/core/utils/instrument";
import { normalizeSymbol } from "@0xsignal/shared";

import { stubFetch } from "../test/fixtures";
import { cleanup, fireEvent, renderDom } from "../../test/render";
import {
  candlePrefetchTarget,
  LIGHT_IDLE_DELAY_MS,
  lightPreloadHandles,
  prefetchCriticalQueries,
  preloadRoute,
  scheduleLightPreload,
  usePreloadOnIntent,
} from "./preload-routes";
import { queryKeys } from "./query-keys";
import { ROUTES } from "./routes";

function stubRoutePreloads(recorded: string[]): () => void {
  const originals = ROUTES.map((route) => [route, route.handle.preload] as const);
  for (const [route] of originals) {
    route.handle.preload = () => {
      recorded.push(route.handle.chunk);
      return Promise.resolve();
    };
  }
  return () => {
    for (const [route, preload] of originals) route.handle.preload = preload;
  };
}

function IntentLink() {
  const onIntent = usePreloadOnIntent();
  return createElement(
    "a",
    {
      href: "/alerts",
      "data-preload-path": "/alerts",
      onMouseEnter: onIntent,
      onFocus: onIntent,
      onPointerDown: onIntent,
    } as AnchorHTMLAttributes<HTMLAnchorElement>,
    "Alerts",
  );
}

describe("candlePrefetchTarget", () => {
  test("the prefetch key is exactly the key the chart hook reads", () => {
    const target = candlePrefetchTarget("BTC");

    // The chart hook builds its key from the same shared limit constant.
    const chartKey = queryKeys.market.candles(
      normalizeSymbol("BTC"),
      mapToHLInterval("1h"),
      CHART_CANDLE_LIMIT,
    );

    expect(target.queryKey).toEqual(chartKey);
    expect(target.limit).toBe(CHART_CANDLE_LIMIT);
  });

  test("the shared limit is the chart's 250-bar window", () => {
    expect(candlePrefetchTarget("PURR/USDC").queryKey[4]).toBe(CHART_CANDLE_LIMIT);
  });
});

describe("route preload strategy", () => {
  afterEach(cleanup);

  test("light idle preload skips the heavy trade chart route and dedupes chunks", () => {
    const handles = lightPreloadHandles();
    const chunks = handles.map((handle) => handle.chunk);
    expect(chunks).not.toContain("asset-detail");
    expect(chunks).toEqual(expect.arrayContaining(["whales", "calendar", "portfolio", "alerts"]));
    expect(new Set(chunks).size).toBe(chunks.length);
    expect(handles.every((handle) => handle.heavy !== true)).toBe(true);
    expect(ROUTES.find((route) => route.path === "/trade")?.handle.heavy).toBe(true);
  });

  test("boot idle waits for the long quiet beat and never warms the trade chart", () => {
    jest.useFakeTimers();
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    const savedIdle = idleWindow.requestIdleCallback;
    const savedCancel = idleWindow.cancelIdleCallback;
    Reflect.deleteProperty(idleWindow, "requestIdleCallback");
    Reflect.deleteProperty(idleWindow, "cancelIdleCallback");
    const recorded: string[] = [];
    const restore = stubRoutePreloads(recorded);
    let cancel: (() => void) | undefined;
    try {
      cancel = scheduleLightPreload();
      jest.advanceTimersByTime(LIGHT_IDLE_DELAY_MS - 1);
      expect(recorded).toEqual([]);
      jest.advanceTimersByTime(1 + 2_000);
      expect(recorded.length).toBeGreaterThan(0);
      expect(recorded).not.toContain("asset-detail");
    } finally {
      cancel?.();
      restore();
      jest.useRealTimers();
      if (savedIdle !== undefined) Reflect.set(idleWindow, "requestIdleCallback", savedIdle);
      if (savedCancel !== undefined) Reflect.set(idleWindow, "cancelIdleCallback", savedCancel);
    }
  });

  test("boot prefetch requests no market data on non-trade routes", () => {
    const calls = stubFetch({});

    prefetchCriticalQueries("/alerts");

    expect(calls).toHaveLength(0);
  });

  test("link intent still warms exactly the matched route chunk", () => {
    const recorded: string[] = [];
    const restore = stubRoutePreloads(recorded);
    try {
      const view = renderDom(createElement(IntentLink));
      const link = view.getByRole("link", { name: "Alerts" });
      fireEvent.mouseEnter(link);
      fireEvent.focus(link);
      expect(recorded).toEqual(["alerts", "alerts"]);
      recorded.length = 0;
      preloadRoute("/alerts");
      expect(recorded).toEqual(["alerts"]);
    } finally {
      restore();
    }
  });
});
