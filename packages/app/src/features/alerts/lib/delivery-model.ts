import { toast } from "sonner";

import type { AlertChannel, ChannelRow } from "@/services/api/alerts";

import { formatRelativeTime } from "./alert-format";
import type { DeliveryState, PendingLink } from "./delivery-state";

export const TELEGRAM_CHANNEL = "telegram" as const satisfies AlertChannel;

export const CHANNELS: readonly AlertChannel[] = [TELEGRAM_CHANNEL];

export const CHANNEL_NAME: Record<AlertChannel, string> = {
  [TELEGRAM_CHANNEL]: "Telegram",
};

export const OPEN_LABEL: Record<AlertChannel, string> = {
  [TELEGRAM_CHANNEL]: "Open Telegram",
};

export const DELIVERY_SKELETON_KEYS = ["delivery-skeleton-1", "delivery-skeleton-2"] as const;

export const DELIVERY_STATUS_LABEL: Record<DeliveryState["kind"], string> = {
  connected: "Connected",
  pending: "Pending",
  disconnected: "Not connected",
  unavailable: "Unavailable",
};

export async function copyDeliveryCode(code: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(code);
    toast.success("Copied");
  } catch {
    toast.error("Couldn't copy the code");
  }
}

function assertNever(value: never): never {
  throw new Error(`Unhandled delivery state: ${JSON.stringify(value)}`);
}

export function deliveryStatusDetail(state: DeliveryState): string {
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
      return assertNever(state);
  }
}

export function lastDeliveryLabel(state: DeliveryState): string | null {
  if (state.kind !== "connected" || state.row.lastSentAt === null) return null;
  return `Last sent ${formatRelativeTime(state.row.lastSentAt)}`;
}

const IN_APP_ROW_COUNT = 1;

export function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== "" ? error.message : fallback;
}

export function findChannelRow(
  rows: readonly ChannelRow[] | undefined,
  channel: AlertChannel,
): ChannelRow | undefined {
  return rows?.find((row) => row.channel === channel);
}

export function activeDeliveryCount(rows: readonly ChannelRow[] | undefined): number | null {
  if (rows === undefined) return null;
  return IN_APP_ROW_COUNT + rows.filter((row) => row.verifiedAt !== null).length;
}

export function livePendingLink(
  rows: readonly ChannelRow[] | undefined,
  pending: PendingLink | null,
): PendingLink | null {
  if (pending === null || rows === undefined) return pending;
  const confirmed = rows.some((row) => row.channel === pending.channel && row.verifiedAt !== null);
  return confirmed ? null : pending;
}
