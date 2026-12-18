import { Cause, Effect, Match, Option } from "effect";
import { AuthService } from "../application/auth.service";
import type { Session } from "../domain/session";

const AUTH_COOKIE = "access_token";

export const readCookie = (cookieHeader: string | null, name: string): string | null => {
  if (cookieHeader === null) return null;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    const value = part.slice(separator + 1).trim();
    return value === "" ? null : value;
  }
  return null;
};

const bearerToken = (request: Request): string | null => {
  const header = request.headers.get("authorization");
  if (header === null) return null;
  const token = /^Bearer\s+(.+)$/i.exec(header)?.[1]?.trim();
  return token === undefined || token === "" ? null : token;
};

export const extractSessionToken = (request: Request): string | null =>
  bearerToken(request) ?? readCookie(request.headers.get("cookie"), AUTH_COOKIE);

type StatusError = {
  readonly status: number;
  readonly message?: string | undefined;
  readonly code?: string | undefined;
};

const isStatusError = (error: unknown): error is StatusError =>
  typeof error === "object" &&
  error !== null &&
  "status" in error &&
  typeof error.status === "number";

const internalErrorResponse = (): Response =>
  new Response(JSON.stringify({ error: "Internal error" }), {
    status: 500,
    headers: { "Content-Type": "application/json" },
  });

const toErrorResponse = (error: unknown): Response => {
  if (!isStatusError(error)) return internalErrorResponse();
  const body: Record<string, unknown> = { error: error.message ?? "Internal error" };
  if (error.code !== undefined && error.code !== "") {
    body.code = error.code;
  }
  return new Response(JSON.stringify(body), {
    status: error.status,
    headers: { "Content-Type": "application/json" },
  });
};

const toFailureResponse = (cause: Cause.Cause<unknown>): Response => {
  if (Cause.hasDies(cause) || Cause.hasInterrupts(cause)) return internalErrorResponse();
  const failure = Cause.findErrorOption(cause);
  return Option.isSome(failure) ? toErrorResponse(failure.value) : internalErrorResponse();
};

export const withAuth =
  <E>(handler: (session: Session) => Effect.Effect<Response, E, AuthService>) =>
  (request: Request): Effect.Effect<Response, never, AuthService> =>
    Effect.gen(function* () {
      const authService = yield* AuthService;
      const token = extractSessionToken(request);

      if (token === null) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }

      const sessionResult = yield* authService.verifyToken(token).pipe(
        Effect.map((session) => ({ _tag: "ok" as const, session })),
        Effect.catchTags({
          UserSuspended: (err) =>
            Effect.succeed({ _tag: "suspended" as const, userId: err.userId }),
        }),
        Effect.catch(() => Effect.succeed({ _tag: "error" as const })),
      );

      return yield* Match.value(sessionResult).pipe(
        Match.when({ _tag: "suspended" }, () =>
          Effect.succeed(
            new Response(JSON.stringify({ error: "Forbidden: Account suspended" }), {
              status: 403,
              headers: { "Content-Type": "application/json" },
            }),
          ),
        ),
        Match.when({ _tag: "error" }, () =>
          Effect.succeed(
            new Response(JSON.stringify({ error: "Token invalid or expired" }), {
              status: 401,
              headers: { "Content-Type": "application/json" },
            }),
          ),
        ),
        Match.orElse((s) =>
          handler(s.session).pipe(
            Effect.catchCause((cause) => Effect.succeed(toFailureResponse(cause))),
          ),
        ),
      );
    });
