/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import type { AlertChannel, ChannelRow } from "@/services/api/alerts";

import { activeDeliveryCount, findChannelRow, livePendingLink } from "./delivery-model";
import type { PendingLink } from "./delivery-state";

function channelRow(overrides: Partial<ChannelRow> = {}): ChannelRow {
  return {
    id: "channel-1",
    channel: "telegram",
    destination: "@trader",
    label: null,
    verifiedAt: null,
    lastError: null,
    lastSentAt: null,
    ...overrides,
  };
}

const pendingLink: PendingLink = {
  channel: "telegram",
  code: "ABC12345",
  expiresAt: "2099-01-01T00:00:00.000Z",
  deepLink: "https://t.me/0xsignal_bot?start=ABC12345",
};

describe("activeDeliveryCount", () => {
  test("counts only the in-app row when no channel is enabled", () => {
    expect(activeDeliveryCount([])).toBe(1);
    expect(activeDeliveryCount([channelRow()])).toBe(1);
    expect(activeDeliveryCount(undefined)).toBeNull();
  });

  test("adds every verified channel to the in-app row", () => {
    const rows = [
      channelRow({ id: "channel-1", verifiedAt: "2026-11-26T12:00:00.000Z" }),
      channelRow({ id: "channel-2", verifiedAt: "2026-11-26T12:05:00.000Z" }),
    ];

    expect(activeDeliveryCount(rows)).toBe(3);
  });
});

describe("livePendingLink", () => {
  test("a partially confirmed list counts only verified rows and clears the link", () => {
    const mixed = [
      channelRow({ id: "channel-1", verifiedAt: "2026-11-26T12:00:00.000Z" }),
      channelRow({ id: "channel-2" }),
    ];

    expect(activeDeliveryCount(mixed)).toBe(2);
    expect(livePendingLink(mixed, pendingLink)).toBeNull();
    expect(livePendingLink([channelRow()], pendingLink)).toBe(pendingLink);
    expect(livePendingLink(undefined, pendingLink)).toBe(pendingLink);
    expect(livePendingLink([], null)).toBeNull();
  });

  test("a row for an unknown channel id adds to the count but never fills a known slot", () => {
    const unknownChannel = "slack" as unknown as AlertChannel;
    const rows = [
      channelRow({
        id: "channel-9",
        channel: unknownChannel,
        verifiedAt: "2026-11-26T12:00:00.000Z",
      }),
    ];

    expect(findChannelRow(rows, "telegram")).toBeUndefined();
    expect(findChannelRow(rows, unknownChannel)?.id).toBe("channel-9");
    expect(activeDeliveryCount(rows)).toBe(2);
  });
});
