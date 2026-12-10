/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { hyperliquidSymbolLogoQueryOptions, getSymbolLogoUrl } from "./use-hyperliquid-symbol-logo";
import { tradeAnnotationQueryOptions } from "./use-trade-annotation";

describe("long-lived asset metadata queries", () => {
  test("the logo probe keeps its 24h window and skips reconnect refetches", () => {
    const options = hyperliquidSymbolLogoQueryOptions("BTC");

    expect(options.staleTime).toBe(24 * 60 * 60 * 1000);
    expect(options.gcTime).toBe(24 * 60 * 60 * 1000);
    expect(options.refetchOnReconnect).toBe(false);
  });

  test("a symbol ending in USD resolves to its own icon, never another asset's", () => {
    expect(getSymbolLogoUrl("BUSD")).toBe("https://app.hyperliquid.xyz/coins/BUSD.svg");
    expect(getSymbolLogoUrl("USDT")).toBe("https://app.hyperliquid.xyz/coins/USDT.svg");
    expect(getSymbolLogoUrl("PURR/USDC")).toBe("https://app.hyperliquid.xyz/coins/PURR/USDC.svg");
    expect(getSymbolLogoUrl("xyz:YEETI")).toBe("https://app.hyperliquid.xyz/coins/xyz:YEETI.svg");
  });

  test("an unknown symbol probes exactly one icon URL", async () => {
    const probed: string[] = [];
    const originalImage = globalThis.Image;
    class FakeImage {
      private readonly listeners = new Map<string, () => void>();
      private source = "";
      get src(): string {
        return this.source;
      }
      set src(value: string) {
        this.source = value;
        probed.push(value);
        queueMicrotask(() => this.listeners.get("error")?.());
      }
      addEventListener(type: string, listener: () => void): void {
        this.listeners.set(type, listener);
      }
      removeEventListener(type: string): void {
        this.listeners.delete(type);
      }
    }
    globalThis.Image = FakeImage as unknown as typeof Image;
    try {
      const options = hyperliquidSymbolLogoQueryOptions("UNKNOWN/USDC");

      expect(await options.queryFn()).toBeNull();
      expect(probed).toHaveLength(1);
    } finally {
      globalThis.Image = originalImage;
    }
  });

  test("trade annotations keep their hour-scale window and skip reconnect refetches", () => {
    const options = tradeAnnotationQueryOptions("BTC");

    expect(options.staleTime).toBe(60 * 60 * 1000);
    expect(options.gcTime).toBe(24 * 60 * 60 * 1000);
    expect(options.refetchOnReconnect).toBe(false);
  });
});
