import { createElement, useEffect, useSyncExternalStore } from "react";

import { ConnectWalletPanelsSkeleton } from "@/components/connect-wallet-loading";
import { ConnectWalletSheet } from "@/components/connect-wallet-sheet";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTitleRow,
} from "@/components/ui/dialog";
import { resolveOverlayPresentation } from "@/components/overlays/overlay-policy";
import { WalletProvider } from "@/components/wallet-provider";
import { useFormFactor } from "@/lib/form-factor";

type ConnectWalletPanelsModule = typeof import("@/components/connect-wallet-panels");
type ConnectWalletPanelsComponent = ConnectWalletPanelsModule["ConnectWalletDialogPanels"];

let loadedPanels: ConnectWalletPanelsComponent | null = null;
let panelsPromise: Promise<ConnectWalletPanelsModule> | null = null;
const panelsListeners = new Set<() => void>();

function loadConnectWalletPanels(): Promise<ConnectWalletPanelsModule> {
  panelsPromise ??= import("@/components/connect-wallet-panels").then(
    (module) => {
      loadedPanels = module.ConnectWalletDialogPanels;
      for (const listener of panelsListeners) listener();
      return module;
    },
    (error: unknown) => {
      panelsPromise = null;
      throw error;
    },
  );
  return panelsPromise;
}

void loadConnectWalletPanels();

function subscribeLoadedPanels(listener: () => void): () => void {
  panelsListeners.add(listener);
  return () => {
    panelsListeners.delete(listener);
  };
}

function loadedPanelsSnapshot(): ConnectWalletPanelsComponent | null {
  return loadedPanels;
}

interface ConnectWalletDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const CONNECT_WALLET_TITLE = "Connect Wallet";
const CONNECT_WALLET_DESCRIPTION = "Connect a wallet to trade, or sign in to keep your data.";

export function ConnectWalletDialog(props: ConnectWalletDialogProps) {
  return <ConnectWalletDialogContent {...props} />;
}

function ConnectWalletPanels({
  open,
  onOpenChange,
  layout,
}: ConnectWalletDialogProps & { readonly layout: "split" | "stacked" }) {
  const Panels = useSyncExternalStore(subscribeLoadedPanels, loadedPanelsSnapshot, () => null);

  useEffect(() => {
    if (Panels !== null) return;
    void loadConnectWalletPanels().catch(() => null);
  }, [Panels]);

  const fallback = <ConnectWalletPanelsSkeleton layout={layout} />;
  return (
    <WalletProvider fallback={fallback}>
      {Panels === null ? fallback : createElement(Panels, { open, onOpenChange, layout })}
    </WalletProvider>
  );
}

function ConnectWalletDialogContent({ open, onOpenChange }: ConnectWalletDialogProps) {
  const formFactor = useFormFactor();
  const presentation = resolveOverlayPresentation("wallet-connect", formFactor);

  if (presentation === "full-sheet") {
    return (
      <ConnectWalletSheet
        open={open}
        onOpenChange={onOpenChange}
        title={CONNECT_WALLET_TITLE}
        description={CONNECT_WALLET_DESCRIPTION}
      >
        <ConnectWalletPanels open={open} onOpenChange={onOpenChange} layout="stacked" />
      </ConnectWalletSheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent layout="split" className="gap-(--panel-pad)">
        <DialogHeader>
          <DialogTitleRow>
            <DialogTitle className="text-balance">{CONNECT_WALLET_TITLE}</DialogTitle>
          </DialogTitleRow>
          <DialogDescription>{CONNECT_WALLET_DESCRIPTION}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <ConnectWalletPanels open={open} onOpenChange={onOpenChange} layout="split" />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
