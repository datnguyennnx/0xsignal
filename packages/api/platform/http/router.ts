import { Effect, Option, Schema } from "effect";
import {
  asHttpError,
  errorResponse,
  internalErrorResponse,
  type HttpError,
} from "./error-response";
import type { Route } from "./route-contracts";

const HttpErrorSchema = Schema.Struct({
  status: Schema.Int,
  message: Schema.String,
  code: Schema.optional(Schema.String),
  retryable: Schema.Boolean,
  retryAfterSeconds: Schema.optional(Schema.Int),
});

const decodeHttpError = Schema.decodeUnknownOption(HttpErrorSchema, { onExcessProperty: "error" });

const matchPath = (pattern: string, path: string): boolean => {
  if (pattern === path) return true;

  if (pattern.includes(":")) {
    const regexStr = pattern.replaceAll(/:([^/]+)/g, "([^/]+)");
    return new RegExp(`^${regexStr}$`).test(path);
  }

  return false;
};

export const createRouter = <R>(
  routes: ReadonlyArray<Route<R, unknown>>,
): ((request: Request) => Effect.Effect<Response, never, R>) => {
  return (request) =>
    Effect.gen(function* () {
      const url = new URL(request.url);
      const path = url.pathname;
      const method = request.method.toUpperCase();

      const route = routes.find(
        (candidate) => matchPath(candidate.path, path) && candidate.method === method,
      );
      if (!route) {
        if (routes.some((candidate) => matchPath(candidate.path, path))) {
          return errorResponse(asHttpError(405, `Method ${method} not allowed`));
        }
        return errorResponse(asHttpError(404, "Not found"));
      }

      return yield* route.handler(request, url);
    }).pipe(
      Effect.catch((error: unknown) => {
        const decoded = decodeHttpError(error);
        if (Option.isNone(decoded)) {
          return Effect.succeed(internalErrorResponse());
        }

        const httpError: HttpError = decoded.value;
        return Effect.succeed(errorResponse(httpError));
      }),
    );
};
