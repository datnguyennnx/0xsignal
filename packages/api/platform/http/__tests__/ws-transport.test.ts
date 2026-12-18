import { describe, expect, it, mock } from "bun:test";
import { Effect } from "effect";
import type { ServerWebSocket } from "bun";
import { asHttpError } from "../error-response";
import { createConnectionCap, createFetchHandler } from "../fetch-handler";
import { capWsHandlers, toBunWebSocketHandler } from "../server";
import {
  defineWsEndpoint,
  type WsEndpoint,
  type WsTransportEndpoint,
  type WsUpgradeServer,
} from "../ws/upgrade";

type Data = { readonly id: string };

const cors = {
  headers: { "access-control-allow-origin": "*" },
  preflight: new Response(null, { status: 204 }),
  applyTo: (headers: Headers) => headers,
};

const noopHandlers = {
  open: () => {},
  message: () => {},
  pong: () => {},
  close: () => {},
};

const makeWs = (upgrade: WsEndpoint<Data>["upgrade"]): WsTransportEndpoint =>
  defineWsEndpoint<Data>({
    path: "/api/ws/market",
    upgrade,
    handlers: noopHandlers,
    owns: (data): data is Data => typeof data === "object" && data !== null,
  });

const makeFetchHandler = (
  upgrade: WsEndpoint<Data>["upgrade"],
  cap?: ReturnType<typeof createConnectionCap>,
) =>
  createFetchHandler(
    (effect) => Effect.runPromise(effect),
    cors,
    [makeWs(upgrade)],
    () => asHttpError(500, "unexpected"),
    () => Effect.succeed(new Response("ok")),
    cap,
  );

describe("websocket transport limits", () => {
  it("accepts N connections and rejects the N+1th", () => {
    const cap = createConnectionCap(2);

    expect(cap.tryAcquire()).toBe(true);
    expect(cap.tryAcquire()).toBe(true);
    expect(cap.tryAcquire()).toBe(false);
    expect(cap.active()).toBe(2);

    cap.release();
    expect(cap.active()).toBe(1);
    expect(cap.tryAcquire()).toBe(true);
  });

  it("rejects an excess upgrade before Bun sees the socket", async () => {
    const cap = createConnectionCap(1);
    expect(cap.tryAcquire()).toBe(true);
    const upgrade = mock(() => undefined);
    const fetchHandler = makeFetchHandler(upgrade, cap);

    const response = await fetchHandler(
      new Request("http://localhost/api/ws/market"),
      {} as WsUpgradeServer<unknown>,
    );

    expect(response?.status).toBe(503);
    expect(upgrade).not.toHaveBeenCalled();
    expect(cap.active()).toBe(1);
  });

  it("releases the slot when the upgrade itself fails", async () => {
    const cap = createConnectionCap(1);
    const upgrade = mock(() => new Response("bad", { status: 400 }));
    const fetchHandler = makeFetchHandler(upgrade, cap);

    const response = await fetchHandler(
      new Request("http://localhost/api/ws/market"),
      {} as WsUpgradeServer<unknown>,
    );

    expect(response?.status).toBe(400);
    expect(cap.active()).toBe(0);
  });

  it("releases a capped socket exactly once across error and close", () => {
    const cap = createConnectionCap(1);
    expect(cap.tryAcquire()).toBe(true);
    let errored = 0;
    let closed = 0;
    const handlers = capWsHandlers(
      {
        ...noopHandlers,
        error: () => {
          errored += 1;
        },
        close: () => {
          closed += 1;
        },
      },
      cap,
    );
    const ws = {} as ServerWebSocket<Data>;

    handlers.error?.(ws, new Error("socket failed"));
    handlers.close(ws);

    expect(errored).toBe(1);
    expect(closed).toBe(1);
    expect(cap.active()).toBe(0);
  });

  it("adapts Bun's error(error, ws) order to the module's error(ws, error)", () => {
    const ws = {} as ServerWebSocket<Data>;
    const failure = new Error("boom");
    const seen: unknown[][] = [];
    const bun = toBunWebSocketHandler({
      ...noopHandlers,
      error: (socket, error) => {
        seen.push([socket, error]);
      },
    });

    bun.error?.(failure, ws);

    expect(seen).toEqual([[ws, failure]]);
  });
});
