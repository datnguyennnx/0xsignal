import { queryClient } from "@/lib/query-client";
import { privateQueryRoots, sessionQueryRoots } from "@/lib/query-keys";

function removeQueryRoots(roots: readonly (readonly string[])[]): void {
  for (const queryKey of roots) queryClient.removeQueries({ queryKey });
}

/**
 * The account's own rows and alert rules. Drop them when the session is lost; whales
 * and market data are public views and stay warm.
 */
export function clearUserQueries(): void {
  removeQueryRoots(sessionQueryRoots);
}

/**
 * Explicit sign-out on a shared device must also hide whales views, which are fetched
 * from public endpoints but show the previous account's interest.
 */
export function clearPrivateQueries(): void {
  removeQueryRoots(privateQueryRoots);
}

export function evictOnSessionLoss(): void {
  clearUserQueries();
}

export function evictOnSignOut(): void {
  clearPrivateQueries();
}
