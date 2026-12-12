import { useSheetClose } from "@/components/overlays/sheet-header";
import { formatCompactUsd } from "@/core/utils/formatters";
import { useOrderFormController } from "@/features/trade/components/order-form-controller";

import { StatusRow } from "./status-row";

const ACTION_CLASS =
  "hit-area focus-ring inline-flex h-(--control-h) items-center rounded-full px-2 type-control font-medium tabular-nums text-foreground disabled:opacity-(--state-disabled-opacity)";

export function MobileMarginSection() {
  const {
    signingDisabled,
    effectiveLeverage,
    effectiveMarginMode,
    marginRequired,
    setAdjustLeverageOpen,
    setMarginModeOpen,
  } = useOrderFormController();
  const closeSheet = useSheetClose();
  const modeLabel = effectiveMarginMode === "cross" ? "Cross" : "Isolated";

  const openEditor = (open: () => void): void => {
    closeSheet();
    open();
  };

  return (
    <div className="flex flex-col">
      <StatusRow label="Leverage">
        <button
          type="button"
          aria-label={`Leverage ${effectiveLeverage}x`}
          disabled={signingDisabled}
          onClick={() => {
            openEditor(() => {
              setAdjustLeverageOpen(true);
            });
          }}
          className={ACTION_CLASS}
        >
          {effectiveLeverage}x
        </button>
      </StatusRow>

      <StatusRow label="Margin mode">
        <button
          type="button"
          aria-label={`Margin mode ${modeLabel}`}
          disabled={signingDisabled}
          onClick={() => {
            openEditor(() => {
              setMarginModeOpen(true);
            });
          }}
          className={ACTION_CLASS}
        >
          {modeLabel}
        </button>
      </StatusRow>

      <StatusRow label="Margin required">
        {marginRequired > 0 ? formatCompactUsd(marginRequired) : "—"}
      </StatusRow>
    </div>
  );
}
