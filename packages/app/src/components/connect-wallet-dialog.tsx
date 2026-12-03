import { useEffect, useRef, useState } from "react";
import { useConnection } from "wagmi";
import { useNavigate } from "react-router";
import { Dialog, DialogBody, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ConnectWalletAddressForm } from "@/components/connect-wallet-address-form";
import { ConnectWalletExplainer } from "@/components/connect-wallet-explainer";
import { ConnectWalletStatus } from "@/components/connect-wallet-status";
import { WalletConnectOptions } from "@/components/wallet-connect-options";
import { WalletProvider } from "@/components/wallet-provider";
import type { ConnectStatus } from "@/components/connect-wallet-utils";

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
    onOpenChange(false);
    void navigate(`/whales/${address}`);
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
      <DialogContent className="w-[48rem]! max-w-[92vw]">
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
      <div className="grid grid-cols-1 @min-[48rem]:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6 p-6">
          <DialogTitle className="pr-10 text-balance">Connect Wallet</DialogTitle>
          <WalletConnectOptions onStatusChange={setConnectStatus} />
          <div aria-hidden="true" className="h-px shrink-0 bg-(--border-subtle)" />
          <ConnectWalletAddressForm onViewAddress={onViewAddress} />
        </div>
        <div className="relative hidden min-w-0 flex-col bg-white/[0.015] p-6 text-foreground @min-[48rem]:flex">
          <div
            aria-hidden="true"
            className="absolute inset-y-6 left-0 w-px bg-linear-to-b from-transparent via-(--border-subtle) to-transparent"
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
