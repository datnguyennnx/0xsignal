import { useId, useState, type ChangeEvent } from "react";
import {
  Dialog,
  DialogBody,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTitleRow,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CONNECT_WALLET_KEYS, ConnectWalletMount } from "@/components/connect-wallet-loader";
import { useAdjustLeverageMutation } from "../hooks/use-adjust-leverage-mutation";
import { AdjustLeveragePanel } from "./adjust-leverage-panel";

interface AdjustLeverageModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentLeverage: number;
  maxLeverage: number;
  assetIndex: number;
  isCross: boolean;
  symbol?: string;
  hasPosition?: boolean;
  onConfirm?: (newLeverage: number) => void;
}

export function AdjustLeverageModal({
  open,
  onOpenChange,
  currentLeverage,
  maxLeverage,
  assetIndex,
  isCross,
  symbol = "this asset",
  hasPosition = false,
  onConfirm,
}: AdjustLeverageModalProps) {
  const [leverage, setLeverage] = useState(currentLeverage);
  const unchanged = leverage === currentLeverage;
  const reasonId = useId();
  const { isPending, confirm } = useAdjustLeverageMutation({
    symbol,
    assetIndex,
    isCross,
    leverage,
    onConfirm,
    onOpenChange,
  });

  // Adjust state during render: the component stays mounted while closed, so the draft
  // must be reset on the open transition, not only when the asset's leverage changes.
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) setLeverage(currentLeverage);
  }

  const [prevCurrentLeverage, setPrevCurrentLeverage] = useState(currentLeverage);
  if (prevCurrentLeverage !== currentLeverage) {
    setPrevCurrentLeverage(currentLeverage);
    setLeverage(currentLeverage);
  }

  const isDecreasingLeverage = hasPosition && leverage < currentLeverage;

  const handleOpenChange = (newOpen: boolean) => {
    onOpenChange(newOpen);
  };

  const handleSliderCommit = (value: number | readonly number[]) => {
    setLeverage(typeof value === "number" ? value : (value[0] ?? 1));
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (!isNaN(val) && val >= 1 && val <= maxLeverage) {
      setLeverage(val);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent layout="form" className="gap-(--panel-pad)" showCloseButton={false}>
        <DialogHeader>
          <DialogTitleRow>
            <DialogTitle>Adjust Leverage</DialogTitle>
            <DialogCloseButton />
          </DialogTitleRow>
          <DialogDescription>
            <span className="font-medium text-foreground">{symbol}</span>
            {" · "}
            {isCross ? "Cross" : "Isolated"}
            {" · "}
            {unchanged ? `currently ${currentLeverage}x` : `${currentLeverage}x → ${leverage}x`}
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          <AdjustLeveragePanel
            leverage={leverage}
            maxLeverage={maxLeverage}
            isDecreasingLeverage={isDecreasingLeverage}
            onSliderCommit={handleSliderCommit}
            onInputChange={handleInputChange}
          />
          <ConnectWalletMount mountKey={CONNECT_WALLET_KEYS.tradeAdjustLeverage} />
        </DialogBody>

        <DialogFooter>
          <span id={reasonId} className="sr-only">
            Leverage is already {currentLeverage}x.
          </span>
          <Button
            variant="cta"
            size="md"
            onClick={confirm}
            disabled={isPending || unchanged}
            aria-describedby={unchanged ? reasonId : undefined}
            className="w-full"
          >
            {isPending ? `Setting ${leverage}×...` : `Set ${leverage}× leverage`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
