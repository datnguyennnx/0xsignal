import { queryClient } from "@/lib/query-client";
import { queryKeys } from "@/lib/query-keys";

/**
 * The account's own rows and alert rules. Drop them when the session is lost; whales
 * and market data are public views and stay warm.
 */
export function clearUserQueries(): void {
  queryClient.removeQueries({ queryKey: queryKeys.user.all });
  queryClient.removeQueries({ queryKey: queryKeys.alerts.all });
}

/**
 * Explicit sign-out on a shared device must also hide whales views, which are fetched
 * from public endpoints but show the previous account's interest.
 */
export function clearPrivateQueries(): void {
  clearUserQueries();
  queryClient.removeQueries({ queryKey: queryKeys.whales.all });
}
