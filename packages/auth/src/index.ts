export type { UserId, User, UserStatus } from "./domain/user";
export { makeUserId } from "./domain/user";
export type { ExchangeAccount } from "./domain/exchange-account";
export type { AgentRegistration } from "./domain/agent-registration";
export type { WalletChallenge } from "./domain/wallet-challenge";
export type { OAuthProvider, OAuthAccount, OAuthProfile } from "./domain/oauth-account";
export type { Session, JwtPayload, AuthTokens } from "./domain/session";
export type { AuthError } from "./domain/errors";

export {
  OAuthStateMismatch,
  OAuthStateExpired,
  OAuthCallbackFailed,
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
} from "./domain/errors";

export { AuthService } from "./application/auth.service";

export { authLayer, AuthInfraLayer } from "./auth.layer";

export { extractSessionToken, readCookie, withAuth } from "./presentation/require-auth";
export { buildAuthRoutes } from "./presentation/auth.routes";

export { MigrationLayer } from "./infrastructure/migration.layer";

export { PostgresConnectionPool } from "./infrastructure/db/postgres";
export { ExchangeAccountRepo } from "./infrastructure/repos/exchange-account.repo";
export { AgentRegistrationRepo } from "./infrastructure/repos/agent-registration.repo";
export { WalletChallengeRepo } from "./infrastructure/repos/wallet-challenge.repo";
