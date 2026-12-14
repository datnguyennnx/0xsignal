import { useCallback, useState } from "react";

import { MobileSheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { AdjustLeveragePanel } from "@/features/trade/components/adjust-leverage-panel";
import { useOrderFormController } from "@/features/trade/components/order-form-controller";
import { useAdjustLeverageMutation } from "@/features/trade/hooks/use-adjust-leverage-mutation";
import { useHyperliquidMeta } from "@/features/trade/hooks/use-hyperliquid-meta";

// The sheet is the surface: the shared panel keeps its field glass for the desktop dialogs
// and inline form, so the mobile sheet flattens that one field instead of stacking a second card.
const FLUSH_FIELD_CLASS =
  "flex flex-col gap-stack " +
  "[&_[data-slot=leverage-field]]:rounded-none [&_[data-slot=leverage-field]]:bg-none " +
  "[&_[data-slot=leverage-field]]:bg-transparent [&_[data-slot=leverage-field]]:p-0 " +
  "[&_[data-slot=leverage-field]]:shadow-none [&_[data-slot=leverage-field]]:backdrop-blur-none";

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

  const shouldBlockClose = useCallback(
    (): boolean => leverage !== effectiveLeverage,
    [leverage, effectiveLeverage],
  );

  return (
    <MobileSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Leverage"
      description={`${normalizedSymbol} · ${modeLabel} · currently ${effectiveLeverage}x`}
      detent="medium"
      sheet="leverage"
      footer={
        <Button
          variant="cta"
          size="md"
          onClick={confirm}
          disabled={isPending || unchanged}
          className="min-h-[40px] w-full text-[length:var(--text-control)]"
        >
          {isPending ? `Setting ${leverage}×...` : `Set ${leverage}× leverage`}
        </Button>
      }
      shouldBlockClose={shouldBlockClose}
    >
      <div className={FLUSH_FIELD_CLASS}>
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
      </div>
    </MobileSheet>
  );
}
