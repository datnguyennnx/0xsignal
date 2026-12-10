import { toAsyncState, type AsyncState, type AsyncStatus } from "@/lib/async-state";

export type RowStatus = Exclude<AsyncStatus, "idle">;

const ROW_STATUS_BY_ASYNC_STATUS = {
  idle: "empty",
  loading: "loading",
  ready: "ready",
  empty: "empty",
  error: "error",
} as const satisfies Record<AsyncStatus, RowStatus>;

export function toRowStatus(state: AsyncState<unknown>): RowStatus {
  return ROW_STATUS_BY_ASYNC_STATUS[state.status];
}

interface RowQuery {
  isLoading: boolean;
  isError: boolean;
  rowCount: number;
}

export function resolveRowStatus({ isLoading, isError, rowCount }: RowQuery): RowStatus {
  return toRowStatus(
    toAsyncState({
      isPending: isLoading,
      isError,
      data: isLoading || isError || rowCount === 0 ? undefined : rowCount,
    }),
  );
}
