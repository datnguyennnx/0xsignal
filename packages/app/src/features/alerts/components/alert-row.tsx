import { cn } from "cn";
import { Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { ApiRule } from "@/services/api/alerts";

import { useDeleteAlert, useUpdateAlert } from "../hooks/use-alert-mutations";
import { describeDeliveryMeta } from "../lib/alert-format";

interface AlertRowActionsProps {
  alert: ApiRule;
  name: string;
  variant: "row" | "card";
}

export function AlertRowActions({ alert, name, variant }: AlertRowActionsProps) {
  const updateAlert = useUpdateAlert();
  const deleteAlert = useDeleteAlert();
  const isCard = variant === "card";

  return (
    <div
      className={
        isCard ? "flex items-center justify-between gap-3 pt-2" : "flex shrink-0 items-center gap-2"
      }
    >
      <label
        className={
          isCard
            ? "hit-area inline-flex cursor-pointer items-center gap-2 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"
            : "relative inline-flex shrink-0 cursor-pointer items-center has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"
        }
      >
        <input
          type="checkbox"
          role="switch"
          aria-checked={alert.enabled}
          aria-label={`Enable alert ${name}`}
          checked={alert.enabled}
          disabled={updateAlert.isPending}
          className="peer sr-only"
          onChange={(event) => {
            updateAlert.mutate({ id: alert.id, enabled: event.target.checked });
          }}
          onKeyDown={(event) => {
            if (isCard || event.key !== "Enter") return;
            event.preventDefault();
            updateAlert.mutate({ id: alert.id, enabled: !alert.enabled });
          }}
        />
        <span
          aria-hidden="true"
          className={cn(
            "focus-peer flex h-[1.25rem] w-[2.25rem] items-center rounded-full bg-muted-foreground p-[0.125rem] peer-checked:bg-primary",
            isCard
              ? "shrink-0 motion-safe:transition-colors motion-safe:duration-(--dur-fast)"
              : "transition-colors duration-(--dur-fast)",
          )}
        >
          <span
            className={cn(
              "size-[1rem] rounded-full bg-background",
              isCard
                ? "motion-safe:transition-transform motion-safe:duration-(--dur-fast)"
                : "transition-transform duration-(--dur-fast)",
              alert.enabled && "translate-x-[1rem]",
            )}
          />
        </span>
        {isCard ? (
          <span className="type-label text-muted-foreground">
            {alert.enabled ? "Enabled" : "Disabled"}
          </span>
        ) : null}
      </label>
      <Button
        variant="ghost"
        size="icon"
        {...(isCard ? {} : { className: "size-[2.25rem]" })}
        aria-label={isCard ? `Delete alert ${name}` : "Delete alert"}
        disabled={deleteAlert.isPending}
        onClick={() => {
          deleteAlert.mutate(alert.id);
        }}
      >
        <Trash2 />
      </Button>
    </div>
  );
}

interface AlertRowProps {
  alert: ApiRule;
  lastFiredAt?: string;
}

export function AlertRow({ alert, lastFiredAt }: AlertRowProps) {
  return (
    <li
      className={cn(
        "flex min-h-[3.5rem] items-center gap-4 py-3",
        "transition-opacity duration-(--dur-fast)",
        !alert.enabled && "opacity-60",
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="truncate type-control font-semibold tabular-nums text-foreground">
          {alert.summary}
        </p>
        <p className="truncate type-label tabular-nums text-muted-foreground">
          {describeDeliveryMeta(alert, lastFiredAt)}
        </p>
      </div>
      <AlertRowActions alert={alert} name={alert.summary} variant="row" />
    </li>
  );
}
