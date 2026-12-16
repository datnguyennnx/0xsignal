/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { createRestFallbackGate } from "./rest-fallback-gate";

describe("user stream REST fallback", () => {
  test("an unconfirmed stream opens REST immediately and only once", () => {
    let restReads = 0;
    const gate = createRestFallbackGate(() => {
      restReads += 1;
    });

    gate.setLive(false);
    expect(restReads).toBe(1);
    gate.setLive(false);
    expect(restReads).toBe(1);
    gate.dispose();
  });

  test("a confirmed stream does not block a later outage fallback", () => {
    let restReads = 0;
    const gate = createRestFallbackGate(() => {
      restReads += 1;
    });

    gate.setLive(true);
    expect(restReads).toBe(0);
    gate.setLive(false);
    expect(restReads).toBe(1);
    gate.dispose();
  });
});
