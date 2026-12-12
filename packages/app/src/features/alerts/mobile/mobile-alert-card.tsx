import { Trash2 } from "lucide-react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/core/utils/formatters";
import { parsePriceSubject } from "@/core/utils/instrument";
import type { ApiRule } from "@/services/api/alerts";

import { useDeleteAlert, useUpdateAlert } from "../hooks/use-alert-mutations";
import { formatRelativeTime } from "../lib/alert-format";

const OP_LABEL = { gte: "≥", lte: "≤", cross: "crosses" } as const;

function marketOf(alert: ApiRule): string {
  if (alert.kind !== "price") return "—";
  return parsePriceSubject(alert.condition.subject) ?? alert.condition.subject;
}

function conditionOf(alert: ApiRule): string {
  if (alert.kind !== "price") return alert.summary;
  return `${OP_LABEL[alert.condition.op]} ${formatPrice(alert.condition.value)}`;
}

function lastFiredOf(lastFiredAt: string | undefined): string {
  return lastFiredAt === undefined ? "Never" : formatRelativeTime(lastFiredAt);
}

function AlertField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className="truncate type-data tabular-nums text-foreground">{value}</dd>
    </div>
  );
}

interface MobileAlertCardProps {
  alert: ApiRule;
  lastFiredAt?: string;
}

export function MobileAlertCard({ alert, lastFiredAt }: MobileAlertCardProps) {
  const updateAlert = useUpdateAlert();
  const deleteAlert = useDeleteAlert();

  return (
    <article
      data-mobile-alert
      data-enabled={alert.enabled}
      className={cn(
        "flex flex-col gap-2 rounded-panel border border-border/60 p-panel",
        "motion-safe:transition-opacity motion-safe:duration-(--dur-fast)",
        !alert.enabled && "opacity-60",
      )}
    >
      <header className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="truncate type-control font-semibold text-foreground">{alert.name}</h3>
          <p className="line-clamp-2 text-pretty type-data text-muted-foreground">
            {alert.summary}
          </p>
        </div>
        <Badge
          variant={alert.enabled ? "secondary" : "outline"}
          className="rounded-[calc(var(--radius-panel)-var(--panel-pad))]! font-normal"
        >
          {alert.enabled ? "Active" : "Paused"}
        </Badge>
      </header>

      <dl className="grid grid-cols-2 gap-x-stack gap-y-1">
        <AlertField label="Market" value={marketOf(alert)} />
        <AlertField label="Condition" value={conditionOf(alert)} />
        <AlertField label="Last fired" value={lastFiredOf(lastFiredAt)} />
        <AlertField
          label="Delivery"
          value={alert.targets.includes("telegram") ? "In-app + Telegram" : "In-app"}
        />
      </dl>

      <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-2">
        <label className="hit-area inline-flex cursor-pointer items-center gap-2 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
          <input
            type="checkbox"
            role="switch"
            aria-checked={alert.enabled}
            aria-label={`Enable alert ${alert.name}`}
            checked={alert.enabled}
            disabled={updateAlert.isPending}
            className="peer sr-only"
            onChange={(event) => {
              updateAlert.mutate({ id: alert.id, enabled: event.target.checked });
            }}
          />
          <span
            aria-hidden="true"
            className={cn(
              "focus-peer flex h-[1.25rem] w-[2.25rem] shrink-0 items-center rounded-full bg-muted-foreground p-[0.125rem]",
              "motion-safe:transition-colors motion-safe:duration-(--dur-fast) peer-checked:bg-primary",
            )}
          >
            <span
              className={cn(
                "size-[1rem] rounded-full bg-background motion-safe:transition-transform motion-safe:duration-(--dur-fast)",
                alert.enabled && "translate-x-[1rem]",
              )}
            />
          </span>
          <span className="type-label text-muted-foreground">
            {alert.enabled ? "Enabled" : "Disabled"}
          </span>
        </label>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Delete alert ${alert.name}`}
          disabled={deleteAlert.isPending}
          onClick={() => {
            deleteAlert.mutate(alert.id);
          }}
        >
          <Trash2 />
        </Button>
      </div>
    </article>
  );
}
