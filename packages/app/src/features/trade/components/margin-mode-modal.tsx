import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
} from "@/components/ui/dialog";
import { Surface } from "@/components/surface/surface";
import { Button } from "@/components/ui/button";
import { CONNECT_WALLET_KEYS, ConnectWalletMount } from "@/components/connect-wallet-loader";
import { useMarginModeMutation } from "../hooks/use-margin-mode-mutation";
import { MarginModeOptions } from "./margin-mode-options";

interface MarginModeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentMode: "cross" | "isolated";
  assetIndex: number;
  currentLeverage: number;
  symbol?: string;
  onConfirm?: (newMode: "cross" | "isolated") => void;
}

export function MarginModeModal({
  open,
  onOpenChange,
  currentMode,
  assetIndex,
  currentLeverage,
  symbol = "this asset",
  onConfirm,
}: MarginModeModalProps) {
  const [mode, setMode] = useState<"cross" | "isolated">(currentMode);
  const { isPending, confirm } = useMarginModeMutation({
    symbol,
    assetIndex,
    leverage: currentLeverage,
    mode,
    onConfirm,
    onOpenChange,
  });

  const handleOpenChange = (newOpen: boolean) => {
    if (newOpen) {
      setMode(currentMode);
    }
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent layout="dialog" className="gap-stack">
        <DialogHeader>
          <DialogTitle>Margin Mode</DialogTitle>
          <DialogDescription>Choose how margin is shared across your positions.</DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-col gap-section-tight overflow-y-auto">
          <MarginModeOptions mode={mode} onModeChange={setMode} />

          <Surface
            surfaceRole="well"
            radius="control"
            className="flex items-center justify-between px-3 py-2"
          >
            <span className="type-data text-muted-foreground">Leverage for {symbol}</span>
            <span className="type-data tabular-nums text-foreground">{currentLeverage}x</span>
          </Surface>
        </div>

        <Button variant="cta" onClick={confirm} disabled={isPending} className="w-full">
          {isPending ? `Setting ${mode}...` : mode === "isolated" ? "Set isolated" : "Set cross"}
        </Button>
        <ConnectWalletMount mountKey={CONNECT_WALLET_KEYS.tradeMarginMode} />
      </DialogContent>
    </Dialog>
  );
}
