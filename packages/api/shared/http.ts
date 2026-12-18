import { Effect } from "effect";
import { asHttpError, type HttpError } from "../platform/http/error-response";

export interface InvalidJsonBodyOptions {
  readonly message?: string;
  readonly code?: string;
}

export const readJsonBody = (
  request: Request,
  invalid: InvalidJsonBodyOptions = {},
): Effect.Effect<unknown, HttpError> =>
  Effect.tryPromise({
    try: () => request.json(),
    catch: () => asHttpError(400, invalid.message ?? "Invalid request body", invalid.code),
  });
