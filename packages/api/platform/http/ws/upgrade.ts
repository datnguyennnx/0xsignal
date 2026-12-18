import type { ServerWebSocket } from "bun";
import type { Effect } from "effect";
import { asHttpError, errorResponse } from "../error-response";
import type { WsEventHandlers } from "../ws";

/** The slice of Bun's `Server` this handler needs, which keeps it testable. */
export type WsUpgradeServer<D> = {
  readonly upgrade: (req: Request, options: { readonly data: D }) => boolean;
};

/** A channel grammar's verdict on the query string, without any module type. */
type WsChannelParseResult<S> =
  | { readonly ok: true; readonly data: S }
  | { readonly ok: false; readonly status: number; readonly message: string };

export type WsUpgradeOptions<S, D> = {
  readonly path: string;
  readonly parseChannel: (params: URLSearchParams) => WsChannelParseResult<S> | undefined;
  readonly createConnectionData: (subscription: S | undefined) => D;
};

/**
 * Runs a path-matched WebSocket upgrade. Returns `undefined` for another path,
 * or after a successful upgrade (the fetch handler must then return `undefined`
 * so Bun owns the socket). A socket without a `channel` starts with zero
 * subscriptions and registers them through `subscribe` frames.
 */
export const handleWsUpgrade = <S, D>(
  url: URL,
  req: Request,
  server: WsUpgradeServer<D>,
  options: WsUpgradeOptions<S, D>,
): Response | undefined => {
  if (url.pathname !== options.path) return undefined;

  const channel = (url.searchParams.get("channel") ?? url.searchParams.get("type") ?? "").trim();
  const parsed = channel === "" ? undefined : options.parseChannel(url.searchParams);
  if (parsed !== undefined && !parsed.ok) {
    return errorResponse(asHttpError(parsed.status, parsed.message));
  }

  const upgraded = server.upgrade(req, {
    data: options.createConnectionData(parsed === undefined ? undefined : parsed.data),
  });

  if (upgraded) return undefined;

  return errorResponse(asHttpError(400, "WebSocket upgrade failed"));
};

/** Runs socket setup work on the app runtime; services stay in the layer. */
export type RunAppEffect = <A, E>(effect: Effect.Effect<A, E>) => Promise<A>;

/** One socket path exposed by the transport. */
export interface WsEndpoint<D> {
  readonly path: string;
  readonly upgrade: (
    url: URL,
    req: Request,
    server: WsUpgradeServer<D>,
  ) => Response | undefined | Promise<Response | undefined>;
  readonly handlers: WsEventHandlers<D>;
  readonly owns: (data: unknown) => data is D;
}

/** Transport view of an endpoint: connection data is opaque; `owns` dispatches. */
export interface WsTransportEndpoint {
  readonly path: string;
  readonly upgrade: (
    url: URL,
    req: Request,
    server: WsUpgradeServer<unknown>,
  ) => Response | undefined | Promise<Response | undefined>;
  readonly handlers: WsEventHandlers<unknown>;
  readonly owns: (data: unknown) => boolean;
}

const eraseHandlers = <D>(
  owns: (data: unknown) => data is D,
  handlers: WsEventHandlers<D>,
): WsEventHandlers<unknown> => {
  const isOwnedSocket = (ws: ServerWebSocket<unknown>): ws is ServerWebSocket<D> => owns(ws.data);

  const erased: WsEventHandlers<unknown> = {
    open: (ws) => {
      if (isOwnedSocket(ws)) handlers.open(ws);
    },
    message: (ws, message) => {
      if (isOwnedSocket(ws)) handlers.message(ws, message);
    },
    pong: (ws) => {
      if (isOwnedSocket(ws)) handlers.pong(ws);
    },
    close: (ws) => {
      if (isOwnedSocket(ws)) handlers.close(ws);
    },
  };

  const onError = handlers.error;
  if (onError === undefined) return erased;
  return {
    ...erased,
    error: (ws, error) => {
      if (isOwnedSocket(ws)) onError(ws, error);
    },
  };
};

/** Erases the connection-data type where the shared Bun handler dispatches by `owns`. */
export const defineWsEndpoint = <D>(endpoint: WsEndpoint<D>): WsTransportEndpoint => ({
  path: endpoint.path,
  owns: endpoint.owns,
  upgrade: (url, req, server) =>
    endpoint.upgrade(url, req, {
      upgrade: (request, options) => server.upgrade(request, options),
    }),
  handlers: eraseHandlers(endpoint.owns, endpoint.handlers),
});

/** An endpoint ready now, or one whose services resolve from the live runtime. */
export type WsEndpointSource =
  | WsTransportEndpoint
  | { readonly prepare: (run: RunAppEffect) => Promise<WsTransportEndpoint> };
