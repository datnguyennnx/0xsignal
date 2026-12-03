import { WalletCoinbase, WalletMetamask } from "@web3icons/react";
import { AlertTriangleIcon, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { useConnect, useConnectors, useSignMessage } from "wagmi";

import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  getWalletAvailability,
  WALLET_LABELS,
  walletIdForConnector,
  type ConnectStatus,
  type WalletId,
} from "@/components/connect-wallet-utils";
import { ApiError } from "@/services/api";
import { linkWalletWithSignature } from "@/services/wallet/link";
import { useAuthStore } from "@/stores/use-auth-store";

interface WalletConnectOptionsProps {
  onStatusChange?: (status: ConnectStatus) => void;
}

const WALLETS = [
  { id: "metamask", icon: WalletMetamask },
  { id: "coinbase", icon: WalletCoinbase },
] as const;

const ROW_CLASS =
  "-mx-3 flex h-13 w-full cursor-pointer items-center gap-3 rounded-control px-3 text-left transition-colors duration-150 hover:bg-white/[0.05] focus-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50";

export function WalletConnectOptions({ onStatusChange }: WalletConnectOptionsProps) {
  const refreshWalletStatus = useAuthStore((s) => s.refreshWalletStatus);
  const { mutateAsync: signMessageAsync } = useSignMessage();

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
  const connectors = useConnectors();
  const hasWalletConnector = WALLETS.some(({ id }) =>
    connectors.some((connector) => walletIdForConnector(connector) === id),
  );

  const handleConnect = (connector: (typeof connectors)[number], wallet: WalletId) => {
    if (getWalletAvailability(wallet) === "missing") {
      onStatusChange?.({ kind: "missing", wallet });
      return;
    }
    onStatusChange?.({ kind: "connecting", wallet });
    mutate({ connector });
  };

  return (
    <div className="flex flex-col gap-1">
      {!hasWalletConnector && (
        <Alert className="p-2">
          <AlertTriangleIcon />
          <AlertDescription className="type-body">
            No wallet connectors available. Install MetaMask or Coinbase Wallet to continue.
          </AlertDescription>
        </Alert>
      )}
      {WALLETS.map(({ id, icon: Icon }) => {
        const connector = connectors.find((c) => walletIdForConnector(c) === id);
        if (connector === undefined) return null;
        return (
          <button
            key={id}
            type="button"
            className={ROW_CLASS}
            disabled={isPending}
            aria-busy={isPending}
            onClick={() => {
              handleConnect(connector, id);
            }}
          >
            <Icon size={32} aria-hidden="true" className="shrink-0" />
            <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-medium text-foreground">
              {isPending ? "Connecting…" : WALLET_LABELS[id]}
            </span>
            <ChevronRight aria-hidden="true" className="size-icon shrink-0 text-muted-foreground" />
          </button>
        );
      })}
    </div>
  );
}
