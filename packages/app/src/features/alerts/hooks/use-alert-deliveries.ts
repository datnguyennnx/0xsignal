import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { toAsyncState } from "@/lib/async-state";
import { queryKeys } from "@/lib/query-keys";
import { ALERT_DELIVERIES_POLL_MS } from "@/lib/timing";
import {
  type AlertDeliveries,
  listAlertDeliveries,
  markAlertDeliveriesSeen,
} from "@/services/api/alerts";
import { useAuthStore } from "@/stores/use-auth-store";
import { useAlertStreamConnected } from "../lib/use-alert-stream";

function deliveriesQueryOptions(isAuthenticated: boolean, streamConnected: boolean) {
  const refetchInterval: number | false = streamConnected ? false : ALERT_DELIVERIES_POLL_MS;
  return {
    queryKey: queryKeys.alerts.deliveries(),
    queryFn: () => listAlertDeliveries(),
    enabled: isAuthenticated,
    refetchInterval,
    refetchOnWindowFocus: false,
  };
}

export function useAlertDeliveries() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const streamConnected = useAlertStreamConnected();
  const result = useQuery(deliveriesQueryOptions(isAuthenticated, streamConnected));

  const state = toAsyncState({
    enabled: isAuthenticated,
    isPending: result.isPending,
    isFetching: result.isFetching,
    isError: result.isError,
    error: result.error,
    data: result.data,
    isEmpty: (data) => data.deliveries.length === 0,
    emptyReason: "first-use",
  });

  return { ...result, state };
}

export function useMarkDeliveriesSeen() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: markAlertDeliveriesSeen,
    onSuccess: () => {
      queryClient.setQueryData<AlertDeliveries>(queryKeys.alerts.deliveries(), (previous) =>
        previous ? { ...previous, unread: 0 } : previous,
      );
    },
  });
}
