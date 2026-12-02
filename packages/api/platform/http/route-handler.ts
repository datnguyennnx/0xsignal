import type { Effect } from "effect";
import type { HttpError } from "./error-response";

/**
 * The single handler shape for module route tables. `Deps` is the service
 * bundle the composition root injects; `Extra` holds the tail a module adds,
 * such as an optional session user id or a wallet authorizer.
 */
export type RouteHandler<Deps, Extra extends unknown[] = []> = (
  request: Request,
  url: URL,
  deps: Deps,
  ...extra: Extra
) => Effect.Effect<Response, HttpError>;
