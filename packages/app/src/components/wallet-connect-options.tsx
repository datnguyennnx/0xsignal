import { WalletCoinbase, WalletMetamask } from "@web3icons/react";
import { AlertTriangleIcon, ChevronRight } from "lucide-react";

import {
  WALLET_LABELS,
  walletIdForConnector,
  type ConnectStatus,
} from "@/components/connect-wallet-utils";
import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useWalletConnect } from "@/components/use-wallet-connect";
import { useLightRef } from "@/lib/light/use-light-ref";

export type { ConnectStatus } from "@/components/connect-wallet-utils";

interface WalletConnectOptionsProps {
  onStatusChange?: (status: ConnectStatus) => void;
}

const WALLETS = [
  { id: "metamask", icon: WalletMetamask },
  { id: "coinbase", icon: WalletCoinbase },
] as const;

const CONTROL_SURFACE = surfaceAttrs({ role: "control" });

const ROW_CLASS =
  "flex h-13 w-full cursor-pointer items-center gap-3 px-3 text-left focus-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-(--state-disabled-opacity)";

export function WalletConnectOptions({ onStatusChange }: WalletConnectOptionsProps) {
  const lightRef = useLightRef();
  const { connect, isPending, connectors } = useWalletConnect(onStatusChange);

  const hasWalletConnector = WALLETS.some(({ id }) =>
    connectors.some((connector) => walletIdForConnector(connector) === id),
  );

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
            {...CONTROL_SURFACE}
            ref={lightRef}
            data-shape="rect"
            className={ROW_CLASS}
            disabled={isPending}
            aria-busy={isPending}
            onClick={() => {
              connect(connector, id);
            }}
          >
            <Icon size={32} aria-hidden="true" className="shrink-0" />
            <span className="min-w-0 flex-1 truncate type-control font-medium text-foreground">
              {isPending ? "Connecting…" : WALLET_LABELS[id]}
            </span>
            <ChevronRight aria-hidden="true" className="size-icon shrink-0 text-muted-foreground" />
          </button>
        );
      })}
    </div>
  );
}
