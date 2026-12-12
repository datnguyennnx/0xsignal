import { useState } from "react";

import { MobileSheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { AdjustLeveragePanel } from "@/features/trade/components/adjust-leverage-panel";
import { useOrderFormController } from "@/features/trade/components/order-form-controller";
import { useAdjustLeverageMutation } from "@/features/trade/hooks/use-adjust-leverage-mutation";
import { useHyperliquidMeta } from "@/features/trade/hooks/use-hyperliquid-meta";

interface MobileLeverageSheetProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

export function MobileLeverageSheet({ open, onOpenChange }: MobileLeverageSheetProps) {
  const {
    normalizedSymbol,
    effectiveLeverage,
    effectiveMarginMode,
    maxLeverage,
    currentAssetPosition,
    setOverrideLeverage,
  } = useOrderFormController();
  const { getAssetIndex } = useHyperliquidMeta();
  const assetIndex = getAssetIndex(normalizedSymbol) ?? 0;
  const [leverage, setLeverage] = useState(effectiveLeverage);
  const modeLabel = effectiveMarginMode === "cross" ? "Cross" : "Isolated";
  const unchanged = leverage === effectiveLeverage;

  const { isPending, confirm } = useAdjustLeverageMutation({
    symbol: normalizedSymbol,
    assetIndex,
    isCross: effectiveMarginMode === "cross",
    leverage,
    onConfirm: setOverrideLeverage,
    onOpenChange,
  });

  return (
    <MobileSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Leverage"
      description={`${normalizedSymbol} · ${modeLabel} · currently ${effectiveLeverage}x`}
      detent="medium"
      sheet="leverage"
    >
      <div className="flex flex-col gap-2">
        <AdjustLeveragePanel
          leverage={leverage}
          maxLeverage={maxLeverage}
          isDecreasingLeverage={currentAssetPosition !== undefined && leverage < effectiveLeverage}
          onSliderCommit={(value) => {
            setLeverage(typeof value === "number" ? value : (value[0] ?? 1));
          }}
          onInputChange={(event) => {
            const next = Number(event.target.value);
            if (!Number.isNaN(next) && next >= 1 && next <= maxLeverage) setLeverage(next);
          }}
        />
        <Button
          variant="cta"
          onClick={confirm}
          disabled={isPending || unchanged}
          className="min-h-[48px] w-full text-[14px]"
        >
          {isPending ? `Setting ${leverage}×...` : `Set ${leverage}× leverage`}
        </Button>
      </div>
    </MobileSheet>
  );
}
