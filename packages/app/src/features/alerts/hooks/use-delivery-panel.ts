import { useEffect, useState } from "react";
import { toast } from "sonner";

import type { AlertChannel, ChannelRow } from "@/services/api/alerts";

import {
  activeDeliveryCount,
  CHANNEL_NAME,
  errorText,
  livePendingLink,
} from "../lib/delivery-model";
import type { PendingLink } from "../lib/delivery-state";
import {
  useAlertChannels,
  useCreateChannelLink,
  useDeleteAlertChannel,
  useTestAlertChannel,
} from "./use-channels";

export function useDeliveryPanel() {
  const [pending, setPending] = useState<PendingLink | null>(null);
  const { data, isError, refetch, state } = useAlertChannels({ poll: pending !== null });
  const createLink = useCreateChannelLink();
  const deleteChannel = useDeleteAlertChannel();
  const testChannel = useTestAlertChannel();

  useEffect(() => {
    if (pending === null) return () => {};
    const remaining = Date.parse(pending.expiresAt) - Date.now();
    const timer = setTimeout(
      () => {
        setPending(null);
      },
      Math.max(0, remaining),
    );
    return () => {
      clearTimeout(timer);
    };
  }, [pending]);

  const connect = (channel: AlertChannel) => {
    createLink.mutate(channel, {
      onSuccess: (link) => {
        setPending({ channel, ...link });
      },
      onError: (error) => {
        toast.error(errorText(error, "Couldn't create a link"));
      },
    });
  };

  const test = (row: ChannelRow) => {
    testChannel.mutate(row.id, {
      onSuccess: () => {
        toast.success("Test message sent");
      },
      onError: (error) => {
        toast.error(errorText(error, "Couldn't send the test"));
      },
    });
  };

  const unlink = (row: ChannelRow) => {
    setPending(null);
    deleteChannel.mutate(row.id, {
      onSuccess: () => {
        toast.success(`${CHANNEL_NAME[row.channel]} unlinked`);
      },
      onError: (error) => {
        toast.error(errorText(error, "Couldn't unlink the channel"));
      },
    });
  };

  const cancel = () => {
    setPending(null);
  };

  const rows = data?.channels;

  return {
    data,
    isError,
    refetch,
    state,
    activeCount: activeDeliveryCount(rows),
    pending: livePendingLink(rows, pending),
    isTesting: (row: ChannelRow | undefined) =>
      testChannel.isPending && testChannel.variables === row?.id,
    isDeleting: (row: ChannelRow | undefined) =>
      deleteChannel.isPending && deleteChannel.variables === row?.id,
    connect,
    test,
    unlink,
    cancel,
  };
}
