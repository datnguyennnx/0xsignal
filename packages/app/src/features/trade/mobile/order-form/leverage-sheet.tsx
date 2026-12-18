import { useCallback, useState } from "react";
import { AlertTriangleIcon } from "lucide-react";

import { AlertNote } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MobileSheet } from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";
import { useOrderFormController } from "@/features/trade/components/order-form-controller-context";
import { useAdjustLeverageMutation } from "@/features/trade/hooks/use-adjust-leverage-mutation";
import { useHyperliquidMeta } from "@/features/trade/hooks/use-hyperliquid-meta";

const BASE_PRESETS = [1, 5, 10, 20] as const;

function leveragePresets(maxLeverage: number): number[] {
  return [...new Set([...BASE_PRESETS, maxLeverage])]
    .filter((preset) => preset >= 1 && preset <= maxLeverage)
    .toSorted((left, right) => left - right);
}

const STEP_BUTTON_CLASS =
  "hit-area focus-ring press motion-control inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-(--state-rest-tint) text-foreground hover:bg-(--state-hover-fill) active:bg-(--state-pressed-tint) disabled:pointer-events-none disabled:opacity-(--state-disabled-opacity)";

const PRESET_CLASS =
  "hit-area focus-ring press motion-control inline-flex h-(--ctl-lg) min-w-0 flex-1 items-center justify-center rounded-md bg-(--option-card-bg) px-2.5 text-[length:var(--text-data)] font-semibold tabular-nums text-foreground select-none aria-pressed:bg-(--selected-fill) aria-pressed:shadow-(--selected-shadow)";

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
  const isDecreasingLeverage = currentAssetPosition !== undefined && leverage < effectiveLeverage;
  const presets = leveragePresets(maxLeverage);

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
          className="w-full text-[length:var(--text-control)]"
        >
          {isPending ? `Setting ${leverage}×...` : `Set ${leverage}× leverage`}
        </Button>
      }
      shouldBlockClose={shouldBlockClose}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col items-center gap-1">
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              aria-label="Decrease leverage"
              disabled={leverage <= 1}
              onClick={() => {
                setLeverage((current) => Math.max(1, current - 1));
              }}
              className={STEP_BUTTON_CLASS}
            >
              <span aria-hidden="true" className="text-(length:--text-title-lg) leading-none">
                −
              </span>
            </button>
            <div className="flex items-baseline justify-center">
              <Input
                bare
                type="number"
                inputMode="numeric"
                min={1}
                max={maxLeverage}
                step={1}
                value={leverage}
                aria-label="Leverage"
                onChange={(event) => {
                  const next = Number(event.target.value);
                  if (!Number.isNaN(next) && next >= 1 && next <= maxLeverage) setLeverage(next);
                }}
                className="h-auto w-14 px-0 bg-transparent text-center text-(length:--text-heading) leading-(--line-height-heading) font-semibold tabular-nums tracking-(--tracking-heading) text-foreground [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <span
                aria-hidden="true"
                className="text-(length:--text-heading) leading-(--line-height-heading) font-semibold tabular-nums tracking-(--tracking-heading) text-muted-foreground"
              >
                ×
              </span>
            </div>
            <button
              type="button"
              aria-label="Increase leverage"
              disabled={leverage >= maxLeverage}
              onClick={() => {
                setLeverage((current) => Math.min(maxLeverage, current + 1));
              }}
              className={STEP_BUTTON_CLASS}
            >
              <span aria-hidden="true" className="text-(length:--text-title-lg) leading-none">
                +
              </span>
            </button>
          </div>
          <p className="type-label tabular-nums text-muted-foreground">Max {maxLeverage}×</p>
        </div>

        <div className="flex flex-col gap-(--space-2)">
          <div className="px-1 py-2">
            <Slider
              value={[leverage]}
              onValueChange={(value) => {
                setLeverage(typeof value === "number" ? value : (value[0] ?? 1));
              }}
              min={1}
              max={maxLeverage}
              step={1}
              aria-label="Leverage"
            />
          </div>
          <div
            data-slot="leverage-endpoints"
            aria-hidden="true"
            className="flex justify-between px-1 type-label tabular-nums text-muted-foreground"
          >
            <span>1×</span>
            <span>{maxLeverage}×</span>
          </div>
          <div className="flex gap-1.5 pt-1">
            {presets.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={leverage === preset}
                onClick={() => {
                  setLeverage(preset);
                }}
                className={PRESET_CLASS}
              >
                {preset}×
              </button>
            ))}
          </div>
          <p className="type-label text-muted-foreground">
            Max position size decreases the higher your leverage.
          </p>
        </div>

        <AlertNote data-slot="leverage-risk">
          <AlertTriangleIcon
            aria-hidden="true"
            className="size-(--icon-sm) shrink-0 translate-y-0.5"
          />
          <span>
            {isDecreasingLeverage
              ? "Decreasing leverage needs more available margin."
              : "Higher leverage increases the risk of liquidation."}
          </span>
        </AlertNote>
      </div>
    </MobileSheet>
  );
}
