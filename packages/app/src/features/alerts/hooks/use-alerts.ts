import { useQuery } from "@tanstack/react-query";

import { toAsyncState } from "@/lib/async-state";
import { queryKeys } from "@/lib/query-keys";
import { listAlerts } from "@/services/api/alerts";
import { useAuthStore } from "@/stores/use-auth-store";

function alertsQueryOptions(isAuthenticated: boolean) {
  return {
    queryKey: queryKeys.alerts.list(),
    queryFn: () => listAlerts(),
    enabled: isAuthenticated,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  };
}

export function useAlerts() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const result = useQuery(alertsQueryOptions(isAuthenticated));

  const state = toAsyncState({
    enabled: isAuthenticated,
    isPending: result.isPending,
    isFetching: result.isFetching,
    isError: result.isError,
    error: result.error,
    data: result.data,
    isEmpty: (data) => data.length === 0,
    emptyReason: "first-use",
  });

  return { ...result, state };
}
