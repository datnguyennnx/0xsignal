/**
 * Shared error contract between backend and frontend.
 *
 * Backend sends: `{ error: "message", code?: "INSUFFICIENT_MARGIN" }`
 * Frontend receives: mapped into `ApiError` with `.code` field.
 */

/** Every wire code the API can emit; the only place the set is written down. */
export const API_ERROR_CODES = {
  validation: "VALIDATION_ERROR",
  insufficientMargin: "INSUFFICIENT_MARGIN",
  notFound: "NOT_FOUND",
  conflict: "CONFLICT",
  forbidden: "FORBIDDEN",
  unauthorized: "UNAUTHORIZED",
  badGateway: "BAD_GATEWAY",
  serviceUnavailable: "SERVICE_UNAVAILABLE",
  internal: "INTERNAL_ERROR",
} as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[keyof typeof API_ERROR_CODES];

const API_ERROR_CODE_VALUES: readonly ApiErrorCode[] = Object.values(API_ERROR_CODES);

/** Narrows an untrusted `code` field to the codes a client knows how to act on. */
export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === "string" && API_ERROR_CODE_VALUES.some((code) => code === value);
}

export interface ApiErrorBody {
  readonly error: string;
  readonly code?: ApiErrorCode;
  readonly status?: number;
}
