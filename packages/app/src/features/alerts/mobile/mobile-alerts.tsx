import { Plus } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MobileEmptyState } from "@/components/mobile/mobile-empty-state";
import type { ApiDelivery } from "@/services/api/alerts";

import { useAlerts } from "../hooks/use-alerts";
import { buildLastFiredByRule } from "../lib/last-fired";

import { MobileAlertCard } from "./mobile-alert-card";
import { MobileDeliveryPanel } from "./mobile-delivery-panel";

const SKELETON_KEYS = [
  "mobile-alert-skeleton-1",
  "mobile-alert-skeleton-2",
  "mobile-alert-skeleton-3",
];

const SKELETON_FIELD_KEYS = ["market", "condition", "last-fired", "delivery"] as const;

function MobileAlertsSkeleton() {
  return (
    <div className="flex flex-col gap-inline">
      <output aria-live="polite" aria-busy="true" className="sr-only">
        Loading alerts
      </output>
      {SKELETON_KEYS.map((key) => (
        <div
          key={key}
          data-mobile-alert-skeleton=""
          aria-hidden="true"
          className="flex flex-col gap-2 p-panel"
        >
          <header className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-0.5">
              <Skeleton className="h-[1lh] w-32 type-control" />
              <Skeleton className="h-[1lh] w-40 type-data" />
            </div>
            <Skeleton className="h-control-chip w-12 rounded-chip" />
          </header>
          <dl className="grid grid-cols-2 gap-x-stack gap-y-1">
            {SKELETON_FIELD_KEYS.map((field) => (
              <div key={field} className="flex min-w-0 flex-col gap-0.5">
                <Skeleton className="h-[1lh] w-14 type-label" />
                <Skeleton className="h-[1lh] w-20 type-data" />
              </div>
            ))}
          </dl>
          <div className="flex items-center justify-between gap-3 pt-2">
            <span className="inline-flex items-center gap-2">
              <Skeleton className="h-[1.25rem] w-[2.25rem] shrink-0 rounded-full" />
              <Skeleton className="h-[1lh] w-12 type-label" />
            </span>
            <Skeleton className="size-(--icon-btn) rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

function MobileAlertsEmpty() {
  return (
    <MobileEmptyState
      compact
      title="No alerts yet."
      description="Create one from a sentence or from the chart."
    />
  );
}

interface MobileAlertsProps {
  deliveries: readonly ApiDelivery[];
  onNewAlert: () => void;
}

export function MobileAlerts({ deliveries, onNewAlert }: MobileAlertsProps) {
  const { state, refetch } = useAlerts();
  const alerts =
    state.status === "ready" ? state.data.filter((alert) => alert.kind === "price") : [];
  const count = state.status === "ready" ? alerts.length : state.status === "empty" ? 0 : null;
  const lastFiredByRule = buildLastFiredByRule(deliveries);
  const centeredState = state.status !== "loading" && alerts.length === 0;

  return (
    <div
      data-testid="mobile-alerts-page"
      className="flex min-h-full flex-col gap-stack [--press-scale:0.96]"
    >
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-(length:--text-title-lg) leading-(--line-height-title-lg) font-semibold tracking-(--tracking-title) text-balance">
            Alerts
          </h1>
          <Button variant="cta" size="md" onClick={onNewAlert}>
            <Plus aria-hidden="true" />
            New alert
          </Button>
        </div>
        <p className="text-pretty type-data text-muted-foreground">
          In-app alerts, plus Telegram when connected.
        </p>
      </header>

      <section
        aria-labelledby="mobile-alerts-heading"
        className={cn("flex flex-col gap-inline", centeredState && "min-h-0 flex-1")}
      >
        <div className="flex items-baseline justify-between gap-4">
          <h2
            id="mobile-alerts-heading"
            className="type-label font-medium tracking-(--tracking-label) text-muted-foreground uppercase"
          >
            Price alerts
          </h2>
          {count === null ? null : (
            <span className="type-label tabular-nums text-muted-foreground">
              {count} {count === 1 ? "rule" : "rules"}
            </span>
          )}
        </div>

        {state.status === "loading" ? (
          <MobileAlertsSkeleton />
        ) : state.status === "error" ? (
          <MobileEmptyState
            compact
            title="Couldn't load alerts"
            description="Check your connection and try again."
            action={
              <Button
                variant="outline"
                className="hit-area"
                onClick={() => {
                  void refetch();
                }}
              >
                Retry
              </Button>
            }
          />
        ) : alerts.length === 0 ? (
          <MobileAlertsEmpty />
        ) : (
          <ul aria-label="Alerts" className="flex flex-col gap-inline">
            {alerts.map((alert) => {
              const lastFiredAt = lastFiredByRule.get(alert.id);
              return (
                <li key={alert.id}>
                  <MobileAlertCard
                    alert={alert}
                    {...(lastFiredAt === undefined ? {} : { lastFiredAt })}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <MobileDeliveryPanel />
    </div>
  );
}
