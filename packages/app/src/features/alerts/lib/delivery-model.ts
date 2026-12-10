import type { AlertChannel, ChannelRow } from "@/services/api/alerts";

import type { PendingLink } from "./delivery-state";

export const CHANNELS: readonly AlertChannel[] = ["telegram"];

export const CHANNEL_NAME: Record<AlertChannel, string> = {
  telegram: "Telegram",
};

export const OPEN_LABEL: Record<AlertChannel, string> = {
  telegram: "Open Telegram",
};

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
