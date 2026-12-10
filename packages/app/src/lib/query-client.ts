import { QueryClient } from "@tanstack/react-query";
import { ApiError, UnauthenticatedError, VALIDATION_ERROR_CODE } from "@/lib/api-error";
import { QUERY_GC_MS, QUERY_STALE_MS, nextReconnectDelay } from "@/lib/timing";

/** Auth failures and missing resources are terminal regardless of the message text. */
const NON_RETRYABLE_STATUSES: ReadonlySet<number> = new Set([401, 403, 404]);

export function shouldRetryQuery(failureCount: number, error: Error): boolean {
  if (error instanceof UnauthenticatedError) return false;
  if (error instanceof ApiError) {
    if (error.code === VALIDATION_ERROR_CODE) return false;
    if (error.status !== undefined && NON_RETRYABLE_STATUSES.has(error.status)) return false;
  }
  return failureCount < 2;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: QUERY_STALE_MS,

      gcTime: QUERY_GC_MS,

      retry: shouldRetryQuery,
      retryDelay: (attemptIndex) => nextReconnectDelay(attemptIndex),

      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      refetchOnMount: true,

      structuralSharing: true,

      networkMode: "online",
    },
    mutations: {
      retry: 0,
      networkMode: "online",
    },
  },
});
