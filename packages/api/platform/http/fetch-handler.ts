import { Effect } from "effect";
import type { CorsConfig } from "./cors";
import { asHttpError, errorResponse, type HttpError } from "./error-response";
import type { WsTransportEndpoint, WsUpgradeServer } from "./ws/upgrade";

/**
 * Counts live WebSocket connections. Acquiring happens at upgrade time — the
 * earliest point a connection can still be rejected with an HTTP response.
 */
export interface ConnectionCap {
  readonly tryAcquire: () => boolean;
  readonly release: () => void;
  readonly active: () => number;
}

export const createConnectionCap = (limit: number): ConnectionCap => {
  let active = 0;
  return {
    tryAcquire: () => {
      if (active >= limit) return false;
      active += 1;
      return true;
    },
    release: () => {
      if (active > 0) active -= 1;
    },
    active: () => active,
  };
};

export const createFetchHandler = <R>(
  runRequest: (effect: Effect.Effect<Response, never, R>) => Promise<Response>,
  cors: CorsConfig,
  endpoints: ReadonlyArray<WsTransportEndpoint>,
  mapError: (error: unknown) => HttpError,
  handleRequest: (request: Request) => Effect.Effect<Response, never, R>,
  connectionCap?: ConnectionCap,
) => {
  const corsHeaders = cors.headers;
  const applyCors = cors.applyTo;
  const corsPreflight = cors.preflight;
  const endpointsByPath = new Map(endpoints.map((endpoint) => [endpoint.path, endpoint] as const));

  return async (req: Request, server: WsUpgradeServer<unknown>): Promise<Response | undefined> => {
    const url = new URL(req.url);
    const endpoint = endpointsByPath.get(url.pathname);

    if (endpoint !== undefined) {
      // Reject before upgrading: once Bun has the socket there is no HTTP
      // response left to send, only an after-the-fact close.
      if (connectionCap !== undefined && !connectionCap.tryAcquire()) {
        return errorResponse(asHttpError(503, "Too many WebSocket connections"), corsHeaders);
      }

      let wsResult: Response | undefined;
      try {
        wsResult = await endpoint.upgrade(url, req, server);
      } catch (error) {
        connectionCap?.release();
        throw error;
      }

      if (wsResult !== undefined) {
        // Nothing was handed to Bun, so the slot acquired above is not live.
        connectionCap?.release();
        const headers = applyCors(new Headers(wsResult.headers));
        return new Response(wsResult.body, { status: wsResult.status, headers });
      }

      return undefined;
    }

    if (req.method === "OPTIONS") return corsPreflight;

    try {
      const response = await runRequest(
        Effect.gen(function* () {
          yield* Effect.logInfo(`${req.method} ${url.pathname}`);
          return yield* handleRequest(req);
        }),
      );

      const headers = applyCors(new Headers(response.headers));
      return new Response(response.body, { status: response.status, headers });
    } catch (error) {
      // Edge of the World — Bun fetch callback outside Effect context
      console.error("[Request Error]:", error);
      return errorResponse(mapError(error), corsHeaders);
    }
  };
};
