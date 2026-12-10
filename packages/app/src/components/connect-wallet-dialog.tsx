import { useEffect, useRef, useState } from "react";
import { useConnection } from "wagmi";
import { useNavigate } from "react-router";
import { Dialog, DialogBody, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ConnectWalletAddressForm } from "@/components/connect-wallet-address-form";
import { ConnectWalletExplainer } from "@/components/connect-wallet-explainer";
import { ConnectWalletStatus } from "@/components/connect-wallet-status";
import { WalletConnectOptions, type ConnectStatus } from "@/components/wallet-connect-options";
import { WalletProvider } from "@/components/wallet-provider";
import { walletDialogDestination } from "@/lib/shell-slots";

interface ConnectWalletDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ConnectWalletDialog(props: ConnectWalletDialogProps) {
  return (
    <WalletProvider>
      <ConnectWalletDialogContent {...props} />
    </WalletProvider>
  );
}

function ConnectWalletDialogContent({ open, onOpenChange }: ConnectWalletDialogProps) {
  const navigate = useNavigate();

  const handleViewAddress = (address: string) => {
    const destination = walletDialogDestination();
    if (destination === undefined) return;
    onOpenChange(false);
    void navigate(destination.path(address));
  };

  const { isConnected } = useConnection();
  const wasConnectedRef = useRef(isConnected);

  useEffect(() => {
    if (open && isConnected && !wasConnectedRef.current) {
      onOpenChange(false);
    }
    wasConnectedRef.current = isConnected;
  }, [isConnected, open, onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogBody className="p-0!">
          <ConnectWalletDialogPanels onViewAddress={handleViewAddress} />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

interface ConnectWalletDialogPanelsProps {
  onViewAddress: (address: string) => void;
}

function ConnectWalletDialogPanels({ onViewAddress }: ConnectWalletDialogPanelsProps) {
  const [connectStatus, setConnectStatus] = useState<ConnectStatus>({ kind: "idle" });

  return (
    <div className="@container">
      <div className="grid grid-cols-1 @min-[36rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6 p-6">
          <DialogTitle className="pr-10 text-balance">Connect Wallet</DialogTitle>
          <WalletConnectOptions onStatusChange={setConnectStatus} />
          <div aria-hidden="true" className="h-px shrink-0 bg-(--border-subtle)" />
          <ConnectWalletAddressForm onViewAddress={onViewAddress} />
        </div>
        <div className="relative flex min-w-0 flex-col p-6">
          <div
            aria-hidden="true"
            className="absolute top-0 right-6 left-6 h-px bg-linear-to-r from-transparent via-foreground/10 to-transparent @min-[36rem]:top-6 @min-[36rem]:right-auto @min-[36rem]:bottom-6 @min-[36rem]:left-0 @min-[36rem]:h-auto @min-[36rem]:w-px @min-[36rem]:bg-linear-to-b"
          />
          {connectStatus.kind === "idle" ? (
            <ConnectWalletExplainer />
          ) : (
            <ConnectWalletStatus status={connectStatus} />
          )}
        </div>
      </div>
    </div>
  );
}
