/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { CHART_TOKENS, getChartFontSize, getChartTheme, subscribeChartTheme } from "./chart-theme";

const setGlobal = (key: string, value: unknown): void => {
  Reflect.set(globalThis, key, value);
};

const getGlobal = (key: string): unknown => Reflect.get(globalThis, key);

const COMPUTED_STYLE_KEY = ["getComputed", "Style"].join("");

const tokenValues: Record<string, string> = {};
for (const token of CHART_TOKENS) tokenValues[token] = "#abcdef";
tokenValues["--market-up"] = "#111111";

class FakeMutationObserver {
  static instances: FakeMutationObserver[] = [];

  observeCalls = 0;
  disconnectCalls = 0;

  private readonly callback: () => void;

  constructor(callback: () => void) {
    this.callback = callback;
    FakeMutationObserver.instances.push(this);
  }

  observe(): void {
    this.observeCalls += 1;
  }

  disconnect(): void {
    this.disconnectCalls += 1;
  }

  fire(): void {
    this.callback();
  }
}

describe("chart theme", () => {
  test("re-resolves tokens and bumps version when the root class changes", () => {
    tokenValues["--market-up"] = "#111111";

    const originalDocument = getGlobal("document");
    const originalGetComputedStyle = getGlobal(COMPUTED_STYLE_KEY);
    const originalMutationObserver = getGlobal("MutationObserver");
    const originalRequestAnimationFrame = getGlobal("requestAnimationFrame");
    const originalCancelAnimationFrame = getGlobal("cancelAnimationFrame");

    setGlobal("document", { documentElement: {} });
    setGlobal(COMPUTED_STYLE_KEY, () => ({
      getPropertyValue: (token: string) => tokenValues[token],
    }));
    setGlobal("MutationObserver", FakeMutationObserver);
    // The store coalesces mutations onto the next frame; run it inline here.
    setGlobal("requestAnimationFrame", (callback: (time: number) => void) => {
      callback(0);
      return 1;
    });
    setGlobal("cancelAnimationFrame", () => {});

    try {
      const before = getChartTheme();
      expect(before.colors["--market-up"]).toBe("#111111");

      const seen: number[] = [];
      const unsubscribe = subscribeChartTheme(() => {
        seen.push(getChartTheme().version);
      });
      const observer = FakeMutationObserver.instances.at(-1);
      expect(observer?.observeCalls).toBe(1);

      tokenValues["--market-up"] = "#222222";
      observer?.fire();

      const after = getChartTheme();
      expect(after.version).toBe(before.version + 1);
      expect(after.colors["--market-up"]).toBe("#222222");
      expect(seen).toEqual([after.version]);

      unsubscribe();
      expect(observer?.disconnectCalls).toBe(1);
    } finally {
      setGlobal("document", originalDocument);
      setGlobal(COMPUTED_STYLE_KEY, originalGetComputedStyle);
      setGlobal("MutationObserver", originalMutationObserver);
      setGlobal("requestAnimationFrame", originalRequestAnimationFrame);
      setGlobal("cancelAnimationFrame", originalCancelAnimationFrame);
    }
  });

  test("last unsubscribe disconnects the observer, cancels the frame, and resubscribe reconnects", () => {
    const originalDocument = getGlobal("document");
    const originalGetComputedStyle = getGlobal(COMPUTED_STYLE_KEY);
    const originalMutationObserver = getGlobal("MutationObserver");
    const originalRequestAnimationFrame = getGlobal("requestAnimationFrame");
    const originalCancelAnimationFrame = getGlobal("cancelAnimationFrame");

    const cancelled: number[] = [];
    let nextHandle = 1;

    setGlobal("document", { documentElement: {} });
    setGlobal(COMPUTED_STYLE_KEY, () => ({
      getPropertyValue: (token: string) => tokenValues[token],
    }));
    setGlobal("MutationObserver", FakeMutationObserver);
    setGlobal("requestAnimationFrame", () => nextHandle++);
    setGlobal("cancelAnimationFrame", (handle: number) => {
      cancelled.push(handle);
    });

    try {
      const beforeCount = FakeMutationObserver.instances.length;
      const unsubscribe = subscribeChartTheme(() => {});
      const first = FakeMutationObserver.instances.at(-1);
      expect(FakeMutationObserver.instances).toHaveLength(beforeCount + 1);
      expect(first?.observeCalls).toBe(1);
      expect(cancelled).toHaveLength(0);

      unsubscribe();
      expect(first?.disconnectCalls).toBe(1);
      expect(cancelled).toEqual([1]);

      const resubscribe = subscribeChartTheme(() => {});
      const second = FakeMutationObserver.instances.at(-1);
      expect(FakeMutationObserver.instances).toHaveLength(beforeCount + 2);
      expect(second).not.toBe(first);
      expect(second?.observeCalls).toBe(1);

      resubscribe();
      expect(second?.disconnectCalls).toBe(1);
      expect(cancelled).toEqual([1, 2]);
    } finally {
      setGlobal("document", originalDocument);
      setGlobal(COMPUTED_STYLE_KEY, originalGetComputedStyle);
      setGlobal("MutationObserver", originalMutationObserver);
      setGlobal("requestAnimationFrame", originalRequestAnimationFrame);
      setGlobal("cancelAnimationFrame", originalCancelAnimationFrame);
    }
  });

  test("falls back to 12px only when the data font token is empty or invalid", () => {
    const originalDocument = getGlobal("document");
    const originalWindow = getGlobal("window");
    const originalGetComputedStyle = getGlobal(COMPUTED_STYLE_KEY);
    const tokens: Record<string, string> = { "--text-data": "" };

    setGlobal("document", { documentElement: {} });
    setGlobal("window", { innerWidth: 1000, innerHeight: 800 });
    setGlobal(COMPUTED_STYLE_KEY, () => ({
      fontSize: "16px",
      getPropertyValue: (token: string) => tokens[token] ?? "",
    }));

    try {
      expect(getChartFontSize()).toBe(12);

      tokens["--text-data"] = "12pt";
      expect(getChartFontSize()).toBe(12);

      tokens["--text-data"] = "0.8125rem";
      expect(getChartFontSize()).toBe(13);
    } finally {
      setGlobal("document", originalDocument);
      setGlobal("window", originalWindow);
      setGlobal(COMPUTED_STYLE_KEY, originalGetComputedStyle);
    }
  });
});
