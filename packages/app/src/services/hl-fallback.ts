import { ApiError } from "@/lib/api-error";
import { readAuthToken } from "@/lib/auth-token";
import {
  getPortfolio,
  getUserFunding,
  getUserHistoricalOrders,
  getUserVaultEquities,
} from "./api/user";

/**
 * The backend routes a browser-direct Hyperliquid read falls back to.
 *
 * Both directions live here so `hl-rest-client` never imports the API layer and
 * the API layer never imports the client: this table is the only seam.
 */

/**
 * These routes are auth-scoped: without a token the direct public read is the
 * whole answer, so the session check happens before any backend request is made.
 */
function requireAuth<T>(read: () => Promise<T>): Promise<T> {
  if (readAuthToken() === null) {
    return Promise.reject(new ApiError("Sign in to read account data"));
  }
  return read();
}

export const backendReads = {
  portfolio: (walletAddress: string) => requireAuth(() => getPortfolio(walletAddress)),
  userFunding: (walletAddress: string, startTime?: number, endTime?: number) =>
    requireAuth(() => getUserFunding(walletAddress, startTime, endTime)),
  userHistoricalOrders: (walletAddress: string) =>
    requireAuth(() => getUserHistoricalOrders(walletAddress)),
  userVaultEquities: (walletAddress: string) =>
    requireAuth(() => getUserVaultEquities(walletAddress)),
} as const;

/** Single rollback switch: set `enabled` to false to send every read via the backend again. */
const DIRECT_READS: { enabled: boolean } = { enabled: true };

/**
 * `classifyFailure` returns `null` when the error never reached Hyperliquid (so the
 * backend may answer instead), or the error to surface when the exchange did answer.
 */
export async function readWithFallback<T>(
  direct: () => Promise<T>,
  backend: () => Promise<T>,
  classifyFailure: (error: unknown) => Error | null,
): Promise<T> {
  if (!DIRECT_READS.enabled) return backend();
  try {
    return await direct();
  } catch (error) {
    const failure = classifyFailure(error);
    if (failure !== null) throw failure;
    return backend();
  }
}
