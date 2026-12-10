import { toast } from "sonner";
import { useConnect, useConnectors, useSignMessage, type Connector } from "wagmi";

import {
  getWalletAvailability,
  walletIdForConnector,
  type ConnectStatus,
  type WalletId,
} from "@/components/connect-wallet-utils";
import { ApiError } from "@/services/api";
import { linkWalletWithSignature } from "@/services/wallet/link";
import { useAuthStore } from "@/stores/use-auth-store";

type StatusChange = (status: ConnectStatus) => void;

export function useWalletConnect(onStatusChange?: StatusChange) {
  const refreshWalletStatus = useAuthStore((s) => s.refreshWalletStatus);
  const { mutateAsync: signMessageAsync } = useSignMessage();
  const connectors = useConnectors();

  const { mutate, isPending } = useConnect({
    mutation: {
      onError: (err, variables) => {
        console.error("[Wallet] Connection failed:", err);
        const connector = variables.connector;
        const wallet = typeof connector === "function" ? null : walletIdForConnector(connector);
        if (wallet !== null) onStatusChange?.({ kind: "error", wallet });
        toast.error("Wallet connection failed", {
          description: "Check your wallet and try again.",
        });
      },
      onSuccess: async (data) => {
        const address =
          typeof data.accounts[0] === "string"
            ? data.accounts[0]
            : (data.accounts[0] as { address?: string })?.address;

        if (address !== undefined && address !== "") {
          try {
            await linkWalletWithSignature(address, signMessageAsync);
          } catch (err) {
            if (!(err instanceof ApiError && err.status === 409)) {
              toast.error("Wallet ownership verification failed", {
                description: "Sign the message in your wallet to prove you own it, then try again.",
              });
            }
          }
          void refreshWalletStatus();
        }
      },
    },
  });

  const connect = (connector: Connector, wallet: WalletId): void => {
    if (getWalletAvailability(wallet) === "missing") {
      onStatusChange?.({ kind: "missing", wallet });
      return;
    }
    onStatusChange?.({ kind: "connecting", wallet });
    mutate({ connector });
  };

  return { connect, isPending, connectors };
}
