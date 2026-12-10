/**
 * Top controls bar for the Order Form — displays margin mode, leverage, and a disabled Classic button.
 *
 * This is a presentational component; modal open/close state is managed by the parent.
 */

import { Button } from "@/components/ui/button";

const BAR_BUTTON_CLASS =
  "flex-1 truncate text-muted-foreground hover:bg-(--control-hover-bg) hover:text-foreground focus-visible:bg-(--selected-fill) focus-visible:text-(--selected-ink) active:bg-(--selected-fill) active:text-(--selected-ink) [--l-shade:transparent] [--surface-edge:0_0_transparent]";

interface LeverageMarginBarProps {
  disabled?: boolean;
  effectiveMarginMode: "cross" | "isolated";
  effectiveLeverage: number;
  onOpenMarginMode: () => void;
  onOpenLeverage: () => void;
}

export function LeverageMarginBar({
  disabled = false,
  effectiveMarginMode,
  effectiveLeverage,
  onOpenMarginMode,
  onOpenLeverage,
}: LeverageMarginBarProps) {
  return (
    <div className="row-actions shrink-0">
      <Button
        variant="secondary"
        onClick={onOpenMarginMode}
        disabled={disabled}
        className={BAR_BUTTON_CLASS}
        type="button"
      >
        {effectiveMarginMode === "cross" ? "Cross" : "Isolated"}
      </Button>
      <Button
        variant="secondary"
        onClick={onOpenLeverage}
        disabled={disabled}
        className={`${BAR_BUTTON_CLASS} tabular-nums`}
        type="button"
      >
        {effectiveLeverage}x
      </Button>
    </div>
  );
}
