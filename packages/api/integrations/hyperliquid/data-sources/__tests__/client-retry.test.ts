import { afterEach, describe, expect, it, vi } from "vitest";
import { Effect } from "effect";
import { HttpError } from "@0xsignal/sdk-hyperliquid";
import { hyperliquidClientLayer, HyperliquidClient } from "../client";

describe("hyperliquid API client transport", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("attempts a 429 response once instead of retrying inside the SDK", async () => {
    const fetchSpy = vi.fn(async () => new Response("rate limited", { status: 429 }));
    vi.stubGlobal("fetch", fetchSpy);

    const client = await Effect.runPromise(
      Effect.gen(function* () {
        return yield* HyperliquidClient;
      }).pipe(Effect.provide(hyperliquidClientLayer)),
    );

    const error = await client.info.allMids({}).catch((cause: unknown) => cause);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(429);
  });
});
