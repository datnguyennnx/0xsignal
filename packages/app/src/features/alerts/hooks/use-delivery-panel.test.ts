/// <reference types="bun-types" />
import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";

import "../../../../test/setup";

import { act, cleanup, renderHook } from "@testing-library/react";
import * as sonnerModule from "sonner";

import { stubModule } from "../../../../test/isolate";

import type { AsyncState } from "@/lib/async-state";
import type { AlertChannel, AlertChannels, ChannelRow } from "@/services/api/alerts";

import * as channelsModule from "./use-channels";

interface MutationOptions {
  onSuccess?: (value: unknown) => void;
  onError?: (error: unknown) => void;
}

interface MutationStub {
  isPending: boolean;
  variables: string | undefined;
  mutate: (arg: string, options?: MutationOptions) => void;
}

let channelData: AlertChannels | undefined;
let channelState: AsyncState<AlertChannels> = { status: "idle" };
let linkOptions: MutationOptions | undefined;
let deleteOptions: MutationOptions | undefined;
const linkCalls: AlertChannel[] = [];
const deleteCalls: string[] = [];
const testCalls: string[] = [];
const toastSuccess = mock((_message: string) => {});
const toastError = mock((_message: string) => {});

const createLink: MutationStub = {
  isPending: false,
  variables: undefined,
  mutate: (channel, options) => {
    linkCalls.push(channel as AlertChannel);
    linkOptions = options;
  },
};

const deleteChannel: MutationStub = {
  isPending: false,
  variables: undefined,
  mutate: (id, options) => {
    deleteCalls.push(id);
    deleteOptions = options;
  },
};

const testChannel: MutationStub = {
  isPending: false,
  variables: undefined,
  mutate: (id) => {
    testCalls.push(id);
  },
};

const sonner = stubModule(sonnerModule, () => ({
  toast: Object.assign(() => {}, { success: toastSuccess, error: toastError }),
}));

const channels = stubModule(channelsModule, () => ({
  useAlertChannels: () => ({
    data: channelData,
    isError: false,
    refetch: () => {},
    state: channelState,
  }),
  useCreateChannelLink: () => createLink,
  useDeleteAlertChannel: () => deleteChannel,
  useTestAlertChannel: () => testChannel,
}));

const { useDeliveryPanel } = await import("./use-delivery-panel");

function setChannels(response: AlertChannels): void {
  channelData = response;
  channelState =
    response.channels.length === 0
      ? { status: "empty", reason: "first-use" }
      : { status: "ready", data: response, stale: false };
}

function row(overrides: Partial<ChannelRow> = {}): ChannelRow {
  return {
    id: "channel-1",
    channel: "telegram",
    destination: "@trader",
    label: "Trader",
    verifiedAt: null,
    lastError: null,
    lastSentAt: null,
    ...overrides,
  };
}

function resetStubs(): void {
  channelData = undefined;
  channelState = { status: "idle" };
  linkOptions = undefined;
  deleteOptions = undefined;
  linkCalls.length = 0;
  deleteCalls.length = 0;
  testCalls.length = 0;
  for (const stub of [createLink, deleteChannel, testChannel]) {
    stub.isPending = false;
    stub.variables = undefined;
  }
  mock.clearAllMocks();
}

beforeEach(resetStubs);

afterEach(() => {
  cleanup();
});

afterAll(() => {
  sonner.restore();
  channels.restore();
});

describe("useDeliveryPanel", () => {
  test("counts the in-app row plus each verified channel", () => {
    setChannels({
      channels: [row(), row({ id: "channel-2", verifiedAt: "2026-11-26T12:00:00.000Z" })],
      available: { telegram: true },
    });
    const { result, rerender } = renderHook(() => useDeliveryPanel());

    expect(result.current.activeCount).toBe(2);

    channelData = undefined;
    channelState = { status: "idle" };
    rerender();

    expect(result.current.activeCount).toBeNull();
  });

  test("accepts a link into the pending state", () => {
    setChannels({ channels: [], available: { telegram: true } });
    const { result } = renderHook(() => useDeliveryPanel());

    act(() => {
      result.current.connect("telegram");
    });
    act(() => {
      linkOptions?.onSuccess?.({
        code: "ABC12345",
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        deepLink: null,
      });
    });

    expect(result.current.pending?.code).toBe("ABC12345");
  });

  test("drops the pending link once its expiry passes", async () => {
    setChannels({ channels: [], available: { telegram: true } });
    const { result } = renderHook(() => useDeliveryPanel());

    act(() => {
      result.current.connect("telegram");
    });
    act(() => {
      linkOptions?.onSuccess?.({
        code: "ABC12345",
        expiresAt: new Date(Date.now() + 10).toISOString(),
        deepLink: null,
      });
    });

    expect(result.current.pending?.code).toBe("ABC12345");

    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 40);
      });
    });

    expect(result.current.pending).toBeNull();
  });

  test("binds the testing and deleting predicates to their row", () => {
    setChannels({ channels: [row()], available: { telegram: true } });
    const { result, rerender } = renderHook(() => useDeliveryPanel());
    const active = row();
    const other = row({ id: "channel-2" });

    testChannel.isPending = true;
    testChannel.variables = "channel-1";
    rerender();

    expect(result.current.isTesting(active)).toBe(true);
    expect(result.current.isTesting(other)).toBe(false);

    deleteChannel.isPending = true;
    deleteChannel.variables = "channel-1";
    rerender();

    expect(result.current.isDeleting(active)).toBe(true);
    expect(result.current.isDeleting(other)).toBe(false);
  });

  test("unlink deletes the row, clears the code, and reports it", () => {
    setChannels({ channels: [row()], available: { telegram: true } });
    const { result } = renderHook(() => useDeliveryPanel());

    act(() => {
      result.current.connect("telegram");
    });
    act(() => {
      linkOptions?.onSuccess?.({
        code: "ABC12345",
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        deepLink: null,
      });
    });

    expect(result.current.pending).not.toBeNull();

    act(() => {
      result.current.unlink(row());
    });
    act(() => {
      deleteOptions?.onSuccess?.(undefined);
    });

    expect(deleteCalls).toEqual(["channel-1"]);
    expect(result.current.pending).toBeNull();
    expect(toastSuccess).toHaveBeenCalledWith("Telegram unlinked");
  });
});
