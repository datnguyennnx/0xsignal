/// <reference types="bun-types" />
import { afterAll, describe, expect, test } from "bun:test";
import type { ReactElement } from "react";

import type { AsyncState } from "@/lib/async-state";
import type { AlertChannels, ChannelRow } from "@/services/api/alerts";

import { renderMarkup } from "../../../../test/render";
import { stubModule } from "../../../../test/isolate";

import * as channelsModule from "../hooks/use-channels";

let channelData: AlertChannels | undefined;
let channelState: AsyncState<AlertChannels> = { status: "idle" };

/** Mirrors the hook: data absent with no request in flight is idle, never loading. */
function setChannels(response: AlertChannels): void {
  channelData = response;
  channelState =
    response.channels.length === 0
      ? { status: "empty", reason: "first-use" }
      : { status: "ready", data: response, stale: false };
}

const noopMutation = () => ({ mutate: () => {}, isPending: false, variables: undefined });

const channels = stubModule(channelsModule, () => ({
  useAlertChannels: () => ({
    data: channelData,
    isError: false,
    refetch: () => {},
    state: channelState,
  }),
  useCreateChannelLink: noopMutation,
  useDeleteAlertChannel: noopMutation,
  useTestAlertChannel: noopMutation,
}));

const { DeliveryPanel, DeliveryChannelRow } = await import("./delivery-panel");

afterAll(() => {
  channels.restore();
});

function textOf(element: ReactElement): string {
  return renderMarkup(element)
    .replaceAll(/<[^>]*>/g, " ")
    .replaceAll(/\s+/g, " ")
    .trim();
}

function connectedRow(overrides: Partial<ChannelRow> = {}): ChannelRow {
  return {
    id: "channel-1",
    channel: "telegram",
    destination: "@trader",
    label: "Trader",
    verifiedAt: "2026-11-26T12:00:00.000Z",
    lastError: null,
    lastSentAt: "2026-11-26T11:58:00.000Z",
    ...overrides,
  };
}

const rowHandlers = {
  onCreateLink: () => {},
  onCancel: () => {},
  onTest: () => {},
  onUnlink: () => {},
  onRetry: () => {},
};

describe("DeliveryPanel", () => {
  if (typeof document === "undefined") {
    test("fails loudly because the DOM is missing", () => {
      throw new Error(
        "DeliveryPanel tests need a DOM; test/setup did not install happy-dom. Fail instead of skipping.",
      );
    });
    return;
  }

  test("shows a not-configured row when the server has no adapter", () => {
    setChannels({
      channels: [],
      available: { telegram: false },
    });

    expect(textOf(<DeliveryPanel />)).toContain("Not configured on this server");
  });

  test("shows the connected label and the Test action", () => {
    setChannels({
      channels: [connectedRow()],
      available: { telegram: true },
    });

    const text = textOf(<DeliveryPanel />);

    expect(text).toContain("Trader");
    expect(text).toContain("Test");
  });

  test("shows the code and the deep link while waiting for confirmation", () => {
    const text = textOf(
      <DeliveryChannelRow
        channel="telegram"
        available
        row={undefined}
        pending={{
          channel: "telegram",
          code: "ABC12345",
          expiresAt: "2099-01-01T00:00:00.000Z",
          deepLink: "https://t.me/0xsignal_bot?start=ABC12345",
        }}
        isTesting={false}
        isDeleting={false}
        {...rowHandlers}
      />,
    );

    expect(text).toContain("ABC12345");
    expect(text).toContain("Open Telegram");
    expect(text).toContain("Waiting for confirmation…");
  });

  test("renders the last error and its retry action", () => {
    setChannels({
      channels: [connectedRow({ lastError: "Chat not found" })],
      available: { telegram: true },
    });

    const text = textOf(<DeliveryPanel />);

    expect(text).toContain("Chat not found");
    expect(text).toContain("Retry");
  });

  test("no data and an idle query paint no skeleton", () => {
    channelData = undefined;
    channelState = { status: "idle" };

    const markup = renderMarkup(<DeliveryPanel />);

    expect(markup).not.toContain('aria-busy="true"');
    expect(markup).not.toContain("Loading");
  });

  test("loading paints two delivery rows with icons, title stack, and action width", () => {
    channelData = undefined;
    channelState = { status: "loading" };

    const markup = renderMarkup(<DeliveryPanel />);

    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain("divide-y divide-border");
    expect(markup.match(/min-h-\[3\.5rem\]/g)).toHaveLength(2);
    expect(markup.match(/size-icon/g)).toHaveLength(2);
    expect(markup.match(/\bw-20\b/g)).toHaveLength(2);
    expect(markup).toContain("type-control");
  });
});
