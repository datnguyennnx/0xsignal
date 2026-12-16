import { useState } from "react";
import { Bell, Loader2, Send } from "lucide-react";
import { toast } from "sonner";

import { MobileSheet } from "@/components/ui/sheet";
import { Surface } from "@/components/surface/surface";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MobileEmptyState } from "@/components/mobile/mobile-empty-state";
import type { AlertChannel, ChannelRow } from "@/services/api/alerts";

import { useDeliveryPanel } from "../hooks/use-delivery-panel";
import { formatRelativeTime } from "../lib/alert-format";
import { CHANNEL_NAME, CHANNELS, findChannelRow, OPEN_LABEL } from "../lib/delivery-model";
import { resolveDeliveryState, type DeliveryState, type PendingLink } from "../lib/delivery-state";

const SKELETON_KEYS = ["mobile-delivery-skeleton-1", "mobile-delivery-skeleton-2"];
const CHANNEL_CARD_CLASS =
  "flex flex-col gap-2 p-panel [&_[data-slot=button][data-shape=rect]]:rounded-[calc(var(--radius-panel)-var(--panel-pad))]!";

const STATUS_LABEL: Record<DeliveryState["kind"], string> = {
  connected: "Connected",
  pending: "Pending",
  disconnected: "Not connected",
  unavailable: "Unavailable",
};

async function copyCode(code: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(code);
    toast.success("Copied");
  } catch {
    toast.error("Couldn't copy the code");
  }
}

function statusDetail(state: DeliveryState): string {
  switch (state.kind) {
    case "connected":
      return state.row.label ?? state.row.destination;
    case "pending":
      return "Waiting for confirmation…";
    case "disconnected":
      return "Not connected";
    case "unavailable":
      return "Not configured on this server";
    default:
      return "Not configured on this server";
  }
}

function lastDelivery(state: DeliveryState): string | null {
  if (state.kind !== "connected" || state.row.lastSentAt === null) return null;
  return `Last sent ${formatRelativeTime(state.row.lastSentAt)}`;
}

interface MobileChannelCardProps {
  channel: AlertChannel;
  available: boolean;
  row: ChannelRow | undefined;
  pending: PendingLink | null;
  isTesting: boolean;
  isDeleting: boolean;
  onCreateLink: () => void;
  onCancel: () => void;
  onTest: () => void;
  onUnlink: () => void;
  onRetry: () => void;
}

function MobileChannelCard({
  channel,
  available,
  row,
  pending,
  isTesting,
  isDeleting,
  onCreateLink,
  onCancel,
  onTest,
  onUnlink,
  onRetry,
}: MobileChannelCardProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const state = resolveDeliveryState(channel, available, row, pending);
  const name = CHANNEL_NAME[channel];
  const ChannelIcon = channel === "telegram" ? Send : Bell;
  const detail = lastDelivery(state);

  return (
    <Surface as="li" surfaceRole="card" className={CHANNEL_CARD_CLASS}>
      <div className="flex items-start gap-2.5">
        <ChannelIcon
          className="mt-0.5 size-icon shrink-0 text-muted-foreground"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate type-control font-semibold text-foreground">{name}</span>
            <Badge
              variant="secondary"
              className="rounded-[calc(var(--radius-panel)-var(--panel-pad))]!"
            >
              {STATUS_LABEL[state.kind]}
            </Badge>
          </div>
          <p className="truncate type-data text-muted-foreground">{statusDetail(state)}</p>
          {detail === null ? null : (
            <p className="truncate type-label tabular-nums text-muted-foreground">{detail}</p>
          )}
        </div>
      </div>

      {state.kind === "pending" ? (
        <div className="flex flex-wrap items-center gap-inline">
          <Badge
            variant="secondary"
            className="max-w-full truncate rounded-[calc(var(--radius-panel)-var(--panel-pad))]! font-mono tabular-nums select-all"
          >
            {state.link.code}
          </Badge>
          <Button
            variant="ghost"
            className="hit-area h-(--control-h)!"
            onClick={() => {
              void copyCode(state.link.code);
            }}
          >
            Copy
          </Button>
          {state.link.deepLink === null ? null : (
            <Button
              variant="secondary"
              className="hit-area h-(--control-h)!"
              render={
                <a
                  href={state.link.deepLink}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={OPEN_LABEL[channel]}
                />
              }
            >
              {OPEN_LABEL[channel]}
            </Button>
          )}
        </div>
      ) : null}

      {row !== undefined && row.lastError !== null ? (
        <div className="flex items-start gap-inline">
          <p className="line-clamp-2 min-w-0 flex-1 type-data text-muted-foreground">
            {row.lastError}
          </p>
          <Button variant="ghost" className="hit-area h-(--control-h)! shrink-0" onClick={onRetry}>
            Retry
          </Button>
        </div>
      ) : null}

      {state.kind === "disconnected" ? (
        <Button
          variant="outline"
          className="hit-area h-(--control-h)! w-full"
          onClick={onCreateLink}
        >
          Connect
        </Button>
      ) : null}

      {state.kind === "pending" ? (
        <Button variant="outline" className="hit-area h-(--control-h)! w-full" onClick={onCancel}>
          Cancel
        </Button>
      ) : null}

      {state.kind === "connected" ? (
        <div className="flex gap-inline">
          <Button
            variant="outline"
            className="hit-area h-(--control-h)! flex-1"
            disabled={isTesting}
            aria-busy={isTesting}
            onClick={onTest}
          >
            {isTesting ? <Loader2 className="motion-safe:animate-spin" aria-hidden="true" /> : null}
            Test
          </Button>
          <Button
            variant="outline"
            className="hit-area h-(--control-h)! flex-1"
            onClick={() => {
              setConfirmOpen(true);
            }}
          >
            Unlink
          </Button>
        </div>
      ) : null}

      <MobileSheet
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Unlink ${name}?`}
        description="Alerts will stop being sent to this channel."
        detent="compact"
        dismissible={false}
        sheet="unlink"
      >
        <div className="flex flex-col gap-(--control-gap) pb-2">
          <Button
            variant="destructive"
            className="hit-area h-(--action-h)! w-full"
            disabled={isDeleting}
            onClick={() => {
              setConfirmOpen(false);
              onUnlink();
            }}
          >
            Unlink
          </Button>
          <Button
            variant="outline"
            className="hit-area h-(--action-h)! w-full"
            onClick={() => {
              setConfirmOpen(false);
            }}
          >
            Cancel
          </Button>
        </div>
      </MobileSheet>
    </Surface>
  );
}

function DeliverySkeleton() {
  return (
    <div className="flex flex-col gap-inline">
      <output aria-live="polite" aria-busy="true" className="sr-only">
        Loading delivery channels
      </output>
      <ul aria-hidden="true" className="flex flex-col gap-inline">
        {SKELETON_KEYS.map((key, index) => (
          <Surface key={key} as="li" surfaceRole="card" className={CHANNEL_CARD_CLASS}>
            <div className="flex items-start gap-2.5">
              <Skeleton className="mt-0.5 size-icon shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-[1lh] w-24 type-control" />
                  <Skeleton className="h-control-chip w-16 rounded-chip" />
                </div>
                <Skeleton className="h-[1lh] w-32 type-data" />
                {index === 0 ? null : <Skeleton className="h-[1lh] w-24 type-label" />}
              </div>
            </div>
            {index === 0 ? null : <Skeleton className="h-(--control-h) w-full rounded-control" />}
          </Surface>
        ))}
      </ul>
    </div>
  );
}

export function MobileDeliveryPanel() {
  const {
    data,
    isError,
    refetch,
    state,
    activeCount,
    pending,
    isTesting,
    isDeleting,
    connect,
    test,
    unlink,
    cancel,
  } = useDeliveryPanel();

  return (
    <section
      data-testid="mobile-delivery-panel"
      aria-labelledby="mobile-delivery-heading"
      className="flex flex-col gap-inline"
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2
          id="mobile-delivery-heading"
          className="type-label font-medium tracking-(--tracking-label) text-muted-foreground uppercase"
        >
          Delivery
        </h2>
        {activeCount === null ? null : (
          <span className="type-label tabular-nums text-muted-foreground">
            {activeCount} active
          </span>
        )}
      </div>
      <p className="text-pretty type-label text-muted-foreground">Where alerts are sent.</p>

      {isError && data === undefined ? (
        <MobileEmptyState
          compact
          title="Couldn't load delivery channels."
          action={
            <Button
              variant="secondary"
              className="hit-area h-(--control-h)! shrink-0 rounded-[calc(var(--radius-panel)-var(--panel-pad))]!"
              onClick={() => {
                void refetch();
              }}
            >
              Retry
            </Button>
          }
        />
      ) : state.status === "loading" ? (
        <DeliverySkeleton />
      ) : data === undefined ? (
        <MobileEmptyState compact title="No delivery channels loaded." />
      ) : (
        <ul aria-label="Delivery channels" className="flex flex-col gap-inline">
          <Surface as="li" surfaceRole="card" className="flex items-center gap-2.5 p-panel">
            <Bell
              className="size-icon shrink-0 text-muted-foreground"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 truncate type-control font-semibold text-foreground">
              In-app
            </span>
            <Badge
              variant="secondary"
              className="rounded-[calc(var(--radius-panel)-var(--panel-pad))]! font-normal text-muted-foreground"
            >
              Always on
            </Badge>
          </Surface>
          {CHANNELS.map((channel) => {
            const row = findChannelRow(data.channels, channel);
            return (
              <MobileChannelCard
                key={channel}
                channel={channel}
                available={data.available[channel]}
                row={row}
                pending={pending}
                isTesting={isTesting(row)}
                isDeleting={isDeleting(row)}
                onCreateLink={() => {
                  connect(channel);
                }}
                onCancel={cancel}
                onTest={() => {
                  if (row !== undefined) test(row);
                }}
                onUnlink={() => {
                  if (row !== undefined) unlink(row);
                }}
                onRetry={() => {
                  if (row !== undefined) test(row);
                }}
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}
