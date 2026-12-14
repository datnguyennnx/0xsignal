import { useState } from "react";
import { Check } from "lucide-react";
import { cn } from "cn";

import { MobileSheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useOrderFormController } from "@/features/trade/components/order-form-controller";
import { useHyperliquidMeta } from "@/features/trade/hooks/use-hyperliquid-meta";
import { useMarginModeMutation } from "@/features/trade/hooks/use-margin-mode-mutation";

const MODES = [
  { value: "cross", label: "Cross", hint: "Shared margin across positions." },
  { value: "isolated", label: "Isolated", hint: "Margin limited to this position." },
] as const;

interface MobileMarginModeSheetProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

export function MobileMarginModeSheet({ open, onOpenChange }: MobileMarginModeSheetProps) {
  const { normalizedSymbol, effectiveLeverage, effectiveMarginMode, setOverrideMarginMode } =
    useOrderFormController();
  const { getAssetIndex } = useHyperliquidMeta();
  const assetIndex = getAssetIndex(normalizedSymbol) ?? 0;
  const [mode, setMode] = useState<"cross" | "isolated">(effectiveMarginMode);

  const { isPending, confirm } = useMarginModeMutation({
    symbol: normalizedSymbol,
    assetIndex,
    leverage: effectiveLeverage,
    mode,
    onConfirm: setOverrideMarginMode,
    onOpenChange,
  });

  return (
    <MobileSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Margin mode"
      description={`${normalizedSymbol} · ${effectiveLeverage}x`}
      detent="compact"
      sheet="margin-mode"
    >
      <div className="flex flex-col gap-2">
        <fieldset aria-label="Margin mode options" className="flex flex-col gap-2">
          {MODES.map((option) => {
            const selected = mode === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-label={`Use ${option.value} margin`}
                aria-pressed={selected}
                onClick={() => {
                  setMode(option.value);
                }}
                className={cn(
                  "flex min-h-[52px] w-full items-center justify-between gap-2 rounded-control border px-3 py-2 text-left",
                  selected
                    ? "border-border bg-(--selected-fill) text-foreground"
                    : "border-border/60 bg-(--option-card-bg) text-muted-foreground",
                )}
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-[length:var(--text-control)] font-semibold">
                    {option.label}
                  </span>
                  <span className="text-[length:var(--text-data)] text-muted-foreground">
                    {option.hint}
                  </span>
                </span>
                <Check
                  aria-hidden="true"
                  className={cn("size-icon-sm shrink-0", selected ? "opacity-100" : "opacity-0")}
                />
              </button>
            );
          })}
        </fieldset>
        <Button
          variant="cta"
          size="md"
          onClick={confirm}
          disabled={isPending}
          className="min-h-[40px] w-full text-[length:var(--text-control)]"
        >
          {isPending ? `Setting ${mode}...` : mode === "isolated" ? "Set isolated" : "Set cross"}
        </Button>
      </div>
    </MobileSheet>
  );
}
