import { useMemo } from "react";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import {
  CONNECT_WALLET_KEYS,
  openConnectWallet,
  warmConnectDialog,
} from "@/components/connect-wallet-loader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { AsyncState } from "@/lib/async-state";
import type { ApiRule } from "@/services/api/alerts";

import { useAlertDeliveries } from "../hooks/use-alert-deliveries";
import { useAlerts } from "../hooks/use-alerts";
import { ALERTS_SIGNED_OUT_COPY } from "../lib/alert-format";
import { buildLastFiredByRule } from "../lib/last-fired";
import { AlertRow } from "./alert-row";

const SKELETON_KEYS = ["alert-skeleton-1", "alert-skeleton-2", "alert-skeleton-3"];
const EMPTY_ALERTS: readonly ApiRule[] = [];
const EMPTY_DELIVERIES: readonly { ruleId: string; firedAt: string }[] = [];

function AlertSkeletonRow() {
  return (
    <div className="flex min-h-[3.5rem] items-center gap-4 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Skeleton className="h-[1.25em] w-2/5 type-control" />
        <Skeleton className="h-[1.2em] w-3/5 type-label" />
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Skeleton className="h-[1.25rem] w-[2.25rem] rounded-full" />
        <Skeleton className="size-[2.25rem]" />
      </div>
    </div>
  );
}

function AlertsSkeleton() {
  return (
    <div aria-busy="true" className="divide-y divide-border">
      {SKELETON_KEYS.map((key) => (
        <AlertSkeletonRow key={key} />
      ))}
    </div>
  );
}

/** The boot refresh decides the session before any alert query is enabled. */
export function AlertsAuthLoading() {
  return (
    <output
      aria-busy="true"
      aria-label="Loading alerts"
      className="flex flex-col gap-stack lg:gap-section"
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-[1.35em] w-28 type-title" />
          <Skeleton className="h-control w-24 shrink-0" />
        </div>
        <Skeleton className="h-[1.35em] w-3/5 type-data" />
      </div>
      <div className="flex flex-col gap-inline">
        <div className="flex items-baseline justify-between gap-4">
          <Skeleton className="h-[1.2em] w-20 type-label" />
          <Skeleton className="h-[1.2em] w-12 type-label" />
        </div>
        <div aria-hidden="true" className="divide-y divide-border">
          {SKELETON_KEYS.map((key) => (
            <AlertSkeletonRow key={key} />
          ))}
        </div>
      </div>
    </output>
  );
}

export function AlertsSignedOut() {
  return (
    <EmptyState
      title={ALERTS_SIGNED_OUT_COPY.title}
      description={ALERTS_SIGNED_OUT_COPY.description}
      action={
        <Button
          variant="outline"
          onPointerDown={warmConnectDialog}
          onTouchStart={warmConnectDialog}
          onClick={() => {
            openConnectWallet(CONNECT_WALLET_KEYS.nav);
          }}
        >
          Sign In
        </Button>
      }
    />
  );
}

function AlertList({ alerts }: { alerts: readonly ApiRule[] }) {
  const { data, isError } = useAlertDeliveries();
  const deliveries = isError ? EMPTY_DELIVERIES : (data?.deliveries ?? EMPTY_DELIVERIES);
  const lastFiredByRule = useMemo(() => buildLastFiredByRule(deliveries), [deliveries]);

  return (
    <ul aria-label="Alerts" className="divide-y divide-border">
      {alerts.map((alert) => {
        const lastFiredAt = lastFiredByRule.get(alert.id);
        return (
          <AlertRow
            key={alert.id}
            alert={alert}
            {...(lastFiredAt === undefined ? {} : { lastFiredAt })}
          />
        );
      })}
    </ul>
  );
}

function AlertsEmpty() {
  return (
    <div className="flex flex-col gap-1 py-8">
      <p className="type-control text-foreground">No alerts yet.</p>
      <p className="type-label text-muted-foreground">
        Create one from a sentence or from the chart.
      </p>
    </div>
  );
}

interface AlertsBodyProps {
  state: AsyncState<ApiRule[]>;
  alerts: readonly ApiRule[];
  onRetry: () => void;
}

function AlertsBody({ state, alerts, onRetry }: AlertsBodyProps) {
  if (state.status === "loading") return <AlertsSkeleton />;
  if (state.status === "error") {
    return (
      <ErrorState
        title="Couldn't load alerts"
        description="Check your connection and try again."
        retryAction={onRetry}
      />
    );
  }
  if (state.status === "ready" && alerts.length > 0) return <AlertList alerts={alerts} />;
  return <AlertsEmpty />;
}

export function AlertsManager() {
  const { state, refetch } = useAlerts();
  const ready = state.status === "ready" ? state.data : null;

  const alerts = useMemo(
    () => (ready === null ? EMPTY_ALERTS : ready.filter((alert) => alert.kind === "price")),
    [ready],
  );
  const count = state.status === "ready" ? alerts.length : state.status === "empty" ? 0 : null;

  return (
    <section aria-labelledby="alerts-heading" className="flex flex-col gap-inline">
      <div className="flex items-baseline justify-between gap-4">
        <h2
          id="alerts-heading"
          className="type-label font-medium tracking-(--tracking-label) text-muted-foreground uppercase"
        >
          Alerts
        </h2>
        {count === null ? null : (
          <span className="type-label tabular-nums text-muted-foreground">
            {count} {count === 1 ? "rule" : "rules"}
          </span>
        )}
      </div>
      <p className="type-label text-muted-foreground">
        Rules that fire when their condition matches.
      </p>

      <AlertsBody
        state={state}
        alerts={alerts}
        onRetry={() => {
          void refetch();
        }}
      />
    </section>
  );
}
