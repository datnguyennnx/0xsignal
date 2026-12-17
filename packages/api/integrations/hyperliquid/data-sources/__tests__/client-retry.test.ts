import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";
import { Effect } from "effect";
import { HttpError } from "@0xsignal/sdk-hyperliquid";
import { hyperliquidClientLayer, HyperliquidClient } from "../client";

describe("hyperliquid API client transport", () => {
  afterEach(() => {
    mock.restore();
  });

  it("attempts a 429 response once instead of retrying inside the SDK", async () => {
    const preconnect = globalThis.fetch.preconnect;
    const fetchSpy = spyOn(globalThis, "fetch").mockImplementation(
      Object.assign(
        async (_input: string | URL | Request, _init?: BunFetchRequestInit) =>
          new Response("rate limited", { status: 429 }),
        { preconnect },
      ),
    );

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
