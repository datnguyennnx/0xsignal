import { ConnectWalletDialogPanels } from "@/components/connect-wallet-panels";
import { ConnectWalletSheet } from "@/components/connect-wallet-sheet";
import {
  Dialog,
  DialogBody,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTitleRow,
} from "@/components/ui/dialog";
import { resolveOverlayPresentation } from "@/components/overlays/overlay-policy";
import { WalletProvider } from "@/components/wallet-provider";
import { useFormFactor } from "@/lib/form-factor";

interface ConnectWalletDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const CONNECT_WALLET_TITLE = "Connect Wallet";
const CONNECT_WALLET_DESCRIPTION = "Connect a wallet to trade, or sign in to keep your data.";

export function ConnectWalletDialog(props: ConnectWalletDialogProps) {
  return (
    <WalletProvider>
      <ConnectWalletDialogContent {...props} />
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
        <ConnectWalletDialogPanels open={open} onOpenChange={onOpenChange} layout="stacked" />
      </ConnectWalletSheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent layout="split" className="gap-(--panel-pad)" showCloseButton={false}>
        <DialogHeader>
          <DialogTitleRow>
            <DialogTitle className="text-balance">{CONNECT_WALLET_TITLE}</DialogTitle>
            <DialogCloseButton />
          </DialogTitleRow>
          <DialogDescription>{CONNECT_WALLET_DESCRIPTION}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <ConnectWalletDialogPanels open={open} onOpenChange={onOpenChange} layout="split" />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
