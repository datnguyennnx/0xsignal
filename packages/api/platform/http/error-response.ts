export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
  });

export type HttpError = {
  readonly status: number;
  readonly message: string;
  readonly code?: string | undefined;
  readonly retryable: boolean;
  /** Set on a 503 so the response carries `Retry-After`. */
  readonly retryAfterSeconds?: number | undefined;
};

export const asHttpError = (
  status: number,
  message: string,
  code?: string,
  retryable = false,
): HttpError => ({
  status,
  message,
  code,
  retryable,
});

const retryAfterHeader = (httpError: HttpError): Record<string, string> =>
  httpError.retryAfterSeconds === undefined
    ? {}
    : { "Retry-After": String(httpError.retryAfterSeconds) };

/** Wire body shared with `@0xsignal/shared`'s `ApiErrorBody`: message plus actionable code. */
const errorBody = (httpError: HttpError): Record<string, unknown> => ({
  error: httpError.message || "Internal server error",
  ...(httpError.code !== undefined && httpError.code !== "" ? { code: httpError.code } : {}),
});

export const errorResponse = (
  httpError: HttpError,
  corsHeaders: Record<string, string> = {},
): Response =>
  json(errorBody(httpError), httpError.status, {
    ...corsHeaders,
    ...retryAfterHeader(httpError),
  });

export const internalErrorResponse = (): Response =>
  errorResponse(asHttpError(500, "Internal server error"));
