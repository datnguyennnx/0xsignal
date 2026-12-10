/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { PreloadSkipped, preloadPnlChart } from "./preload-pnl-chart";

describe("preloadPnlChart", () => {
  test("settles with a typed skip when there is no chart to draw", async () => {
    const hadWindow = Reflect.has(globalThis, "window");
    const windowValue = Reflect.get(globalThis, "window");
    Reflect.deleteProperty(globalThis, "window");
    try {
      const outcome = await preloadPnlChart().catch((reason: unknown) => reason);
      expect(outcome).toBeInstanceOf(PreloadSkipped);
    } finally {
      if (hadWindow) Reflect.set(globalThis, "window", windowValue);
    }
  });
});
