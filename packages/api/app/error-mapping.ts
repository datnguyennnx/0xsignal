import { Match } from "effect";
import { API_ERROR_CODES, isApiErrorCode, type ApiErrorCode } from "@0xsignal/shared";
import {
  NotFoundError,
  ConflictError,
  ValidationError,
  InternalError,
  ServiceUnavailableError,
} from "../shared/errors";
import {
  HyperliquidValidationError,
  InsufficientMarginError,
  HyperliquidInternalError,
} from "../shared/errors";
import { CalendarServiceError } from "../modules/calendar";
import { WhaleServiceError } from "../modules/whales";
import { OrderIntentRepoError } from "../modules/exchange";
import {
  OAuthCallbackFailed,
  OAuthStateExpired,
  OAuthStateMismatch,
  TokenExpired,
  TokenInvalid,
  TokenRevoked,
  UserSuspended,
  AccountNotFound,
  DuplicateLabel,
  WalletAddressClaimed,
  WalletChallengeNotFound,
  WalletChallengeExpired,
  WalletChallengeUsed,
  WalletChallengeAddressMismatch,
} from "@0xsignal/auth";
import { asHttpError, type HttpError } from "../platform/http/error-response";

type ErrorKind = {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly retryable: boolean;
};

const UNKNOWN_KIND: ErrorKind = { status: 500, code: API_ERROR_CODES.internal, retryable: false };

/**
 * A 503 means the shared Hyperliquid budget is spent or the upstream is
 * overloaded. Both refill on a rolling minute, so name that window instead of
 * letting clients retry straight into the same refusal.
 */
const SERVICE_UNAVAILABLE_RETRY_AFTER_SECONDS = 60;

const kinds: Record<string, ErrorKind> = {
  ValidationError: { status: 400, code: API_ERROR_CODES.validation, retryable: false },
  HyperliquidValidationError: { status: 400, code: API_ERROR_CODES.validation, retryable: false },
  InsufficientMarginError: {
    status: 400,
    code: API_ERROR_CODES.insufficientMargin,
    retryable: false,
  },

  NotFoundError: { status: 404, code: API_ERROR_CODES.notFound, retryable: false },
  AccountNotFound: { status: 404, code: API_ERROR_CODES.notFound, retryable: false },

  ConflictError: { status: 409, code: API_ERROR_CODES.conflict, retryable: false },
  DuplicateLabel: { status: 409, code: API_ERROR_CODES.conflict, retryable: false },
  WalletAddressClaimed: { status: 409, code: API_ERROR_CODES.conflict, retryable: false },

  WalletChallengeNotFound: { status: 400, code: API_ERROR_CODES.validation, retryable: false },
  WalletChallengeExpired: { status: 400, code: API_ERROR_CODES.validation, retryable: false },
  WalletChallengeUsed: { status: 400, code: API_ERROR_CODES.validation, retryable: false },
  WalletChallengeAddressMismatch: {
    status: 400,
    code: API_ERROR_CODES.validation,
    retryable: false,
  },

  UserSuspended: { status: 403, code: API_ERROR_CODES.forbidden, retryable: false },

  TokenExpired: { status: 401, code: API_ERROR_CODES.unauthorized, retryable: false },
  TokenInvalid: { status: 401, code: API_ERROR_CODES.unauthorized, retryable: false },
  TokenRevoked: { status: 401, code: API_ERROR_CODES.unauthorized, retryable: false },
  OAuthStateMismatch: { status: 401, code: API_ERROR_CODES.unauthorized, retryable: false },
  OAuthStateExpired: { status: 401, code: API_ERROR_CODES.unauthorized, retryable: false },
  OAuthCallbackFailed: { status: 401, code: API_ERROR_CODES.unauthorized, retryable: false },

  InternalError: { status: 502, code: API_ERROR_CODES.badGateway, retryable: true },
  HyperliquidInternalError: { status: 502, code: API_ERROR_CODES.badGateway, retryable: true },
  ServiceUnavailableError: {
    status: 503,
    code: API_ERROR_CODES.serviceUnavailable,
    retryable: true,
  },

  CalendarServiceError: { status: 500, code: API_ERROR_CODES.internal, retryable: false },
  WhaleServiceError: { status: 500, code: API_ERROR_CODES.internal, retryable: false },
  OrderIntentRepoError: { status: 500, code: API_ERROR_CODES.internal, retryable: false },
};

const fromTag = (tag: string, message: string): HttpError => {
  const kind = kinds[tag] ?? UNKNOWN_KIND;
  return {
    status: kind.status,
    message,
    code: kind.code,
    retryable: kind.retryable,
    retryAfterSeconds: kind.status === 503 ? SERVICE_UNAVAILABLE_RETRY_AFTER_SECONDS : undefined,
  };
};

// An untrusted code reaches the wire only when the client knows how to act on
// it; anything else is dropped instead of leaking an arbitrary upstream string.
const asApiErrorCode = (code: unknown): ApiErrorCode | undefined =>
  isApiErrorCode(code) ? code : undefined;

// A raw SDK 429 is upstream overload, never a client-side 429. Surface 503 so
// callers back off instead of treating the response as their own rate limit.
const fromRawStatus = (status: number, message: string, code?: ApiErrorCode): HttpError =>
  status === 429
    ? {
        status: 503,
        message,
        code: API_ERROR_CODES.serviceUnavailable,
        retryable: true,
        retryAfterSeconds: SERVICE_UNAVAILABLE_RETRY_AFTER_SECONDS,
      }
    : asHttpError(status, message, code);

// Split across two matches: a single Match pipe takes at most 20 arms.
const mapRemainingError = (error: unknown): HttpError =>
  Match.value(error).pipe(
    // Auth-package tagged errors (use hardcoded messages)
    Match.when(Match.instanceOf(AccountNotFound), () =>
      fromTag("AccountNotFound", "Account not found"),
    ),
    Match.when(Match.instanceOf(DuplicateLabel), () =>
      fromTag("DuplicateLabel", "Duplicate label"),
    ),
    Match.when(Match.instanceOf(TokenExpired), () => fromTag("TokenExpired", "Token expired")),
    Match.when(Match.instanceOf(TokenInvalid), () => fromTag("TokenInvalid", "Invalid token")),
    Match.when(Match.instanceOf(TokenRevoked), () => fromTag("TokenRevoked", "Token revoked")),
    Match.when(Match.instanceOf(UserSuspended), () => fromTag("UserSuspended", "User suspended")),
    Match.when(Match.instanceOf(OAuthStateMismatch), () =>
      fromTag("OAuthStateMismatch", "OAuth state mismatch"),
    ),
    Match.when(Match.instanceOf(OAuthStateExpired), () =>
      fromTag("OAuthStateExpired", "OAuth state expired"),
    ),
    Match.when(Match.instanceOf(OAuthCallbackFailed), () =>
      fromTag("OAuthCallbackFailed", "OAuth callback failed"),
    ),
    Match.when(Match.instanceOf(WalletChallengeNotFound), () =>
      fromTag("WalletChallengeNotFound", "No valid wallet challenge; request a new one"),
    ),
    Match.when(Match.instanceOf(WalletChallengeExpired), () =>
      fromTag("WalletChallengeExpired", "Wallet challenge expired; request a new one"),
    ),
    Match.when(Match.instanceOf(WalletChallengeUsed), () =>
      fromTag("WalletChallengeUsed", "Wallet challenge already used; request a new one"),
    ),
    Match.when(Match.instanceOf(WalletChallengeAddressMismatch), () =>
      fromTag("WalletChallengeAddressMismatch", "Wallet challenge does not match this address"),
    ),
    Match.when(Match.instanceOf(WalletAddressClaimed), () =>
      fromTag("WalletAddressClaimed", "Wallet address already linked to another account"),
    ),

    // Plain objects with a message field
    Match.when(
      (e: unknown): e is { message: string; status?: number; code?: unknown } =>
        typeof e === "object" && e !== null && "message" in e,
      (e) => fromRawStatus(e.status ?? 500, e.message, asApiErrorCode(e.code)),
    ),

    // Fallback for primitives, null, etc.
    Match.orElse((e) => asHttpError(500, String(e), UNKNOWN_KIND.code)),
  );

export const mapServiceError = (error: unknown): HttpError =>
  Match.value(error).pipe(
    // Application-level tagged errors
    Match.when(Match.instanceOf(ValidationError), (e) => fromTag("ValidationError", e.message)),
    Match.when(Match.instanceOf(NotFoundError), (e) => fromTag("NotFoundError", e.message)),
    Match.when(Match.instanceOf(ConflictError), (e) => fromTag("ConflictError", e.message)),
    Match.when(Match.instanceOf(InternalError), (e) => fromTag("InternalError", e.message)),
    Match.when(Match.instanceOf(ServiceUnavailableError), (e) =>
      fromTag("ServiceUnavailableError", e.message),
    ),

    // Domain-layer tagged errors
    Match.when(Match.instanceOf(HyperliquidValidationError), (e) =>
      fromTag("HyperliquidValidationError", e.message),
    ),
    Match.when(Match.instanceOf(InsufficientMarginError), (e) =>
      fromTag("InsufficientMarginError", e.message),
    ),
    Match.when(Match.instanceOf(HyperliquidInternalError), (e) =>
      fromTag("HyperliquidInternalError", e.message),
    ),

    // Service-layer failures: retryable false, no upstream transport behind them
    Match.when(Match.instanceOf(CalendarServiceError), (e) =>
      fromTag("CalendarServiceError", e.message),
    ),
    Match.when(Match.instanceOf(WhaleServiceError), (e) => fromTag("WhaleServiceError", e.message)),
    Match.when(Match.instanceOf(OrderIntentRepoError), (e) =>
      fromTag("OrderIntentRepoError", e.message),
    ),

    Match.orElse(mapRemainingError),
  );
