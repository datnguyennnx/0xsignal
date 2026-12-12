import { useState } from "react";

import { useOrderFormController } from "@/features/trade/components/order-form-controller";

import { MobileOrderSummary } from "./entry-sheet-summary";
import { MobileLeverageSheet } from "./leverage-sheet";
import { MobileMarginModeSheet } from "./margin-mode-sheet";
import {
  MobileCostRows,
  MobileOrderTypeSelect,
  MobilePriceField,
  MobileSideToggle,
  MobileSigningNotice,
  MobileSizeField,
  useMobileFieldHost,
} from "./order-form-shared";
import { MobileQuickOrderSummary } from "./quick-order-summary";
import { MobileRiskSection } from "./risk-section";

type SettingsSheet = "margin-mode" | "leverage" | null;

const SETTINGS_CHIP_CLASS =
  "hit-area focus-ring inline-flex h-[36px] min-w-0 flex-1 items-center justify-center gap-1 rounded-full border border-border/60 px-2 text-[12px] font-semibold tabular-nums text-foreground";
const LABEL_CLASS =
  "text-[10px] font-medium uppercase tracking-(--tracking-label) text-muted-foreground";
const GROUP_CLASS = "flex w-full min-w-0 flex-col gap-1.5 border-t border-border/40";

export function MobileQuickOrderFields() {
  const {
    signingDisabled,
    effectiveMarginMode,
    effectiveLeverage,
    orderType,
    setOrderType,
    side,
    setSide,
    price,
    setPrice,
    priceInvalid,
    setPriceInvalid,
    size,
    setSize,
    effectiveBalance,
    sizeAssetOptions,
    safeSizeAsset,
    setSizeAsset,
  } = useOrderFormController();

  const [settingsSheet, setSettingsSheet] = useState<SettingsSheet>(null);
  const rootRef = useMobileFieldHost({ setSize, setPrice, setPriceInvalid });
  const modeLabel = effectiveMarginMode === "cross" ? "Cross" : "Isolated";

  const closeSettings = (open: boolean): void => {
    if (!open) setSettingsSheet(null);
  };

  return (
    <div ref={rootRef} className="flex w-full min-w-0 flex-col">
      <fieldset aria-label="Order settings" className="flex w-full min-w-0 items-center gap-2">
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={`Margin mode ${modeLabel}`}
          onClick={() => {
            setSettingsSheet("margin-mode");
          }}
          className={SETTINGS_CHIP_CLASS}
        >
          {modeLabel}
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={`Leverage ${effectiveLeverage}x`}
          onClick={() => {
            setSettingsSheet("leverage");
          }}
          className={SETTINGS_CHIP_CLASS}
        >
          {effectiveLeverage}x
        </button>
      </fieldset>

      <MobileSigningNotice disabled={signingDisabled} />

      <fieldset disabled={signingDisabled} className="flex w-full min-w-0 flex-col gap-2 pt-2">
        <MobileSideToggle side={side} onSideChange={setSide} />

        <div className={GROUP_CLASS}>
          <span aria-hidden="true" className={LABEL_CLASS}>
            Order type
          </span>
          <MobileOrderTypeSelect orderType={orderType} onOrderTypeChange={setOrderType} />
        </div>

        <div className={GROUP_CLASS}>
          <span aria-hidden="true" className={LABEL_CLASS}>
            Price
          </span>
          <MobilePriceField
            orderType={orderType}
            price={price}
            onPriceChange={(value) => {
              setPrice(value);
              setPriceInvalid(false);
            }}
            invalid={priceInvalid}
          />
        </div>

        <div className={GROUP_CLASS}>
          <MobileSizeField
            size={size}
            onSizeChange={setSize}
            effectiveBalance={effectiveBalance}
            effectiveLeverage={effectiveLeverage}
            safeSizeAsset={safeSizeAsset}
            sizeAssetOptions={sizeAssetOptions}
            onSizeAssetChange={setSizeAsset}
          />
        </div>

        <div className={GROUP_CLASS}>
          <MobileCostRows balance={effectiveBalance} sizeAsset={safeSizeAsset} />
        </div>

        <MobileRiskSection />

        <div className={`${GROUP_CLASS} [&>div]:gap-1.5 [&_span]:text-[12px]`}>
          <MobileOrderSummary />
        </div>
      </fieldset>

      <div className="pt-2">
        <MobileQuickOrderSummary />
      </div>

      {settingsSheet === "margin-mode" && (
        <MobileMarginModeSheet open onOpenChange={closeSettings} />
      )}
      {settingsSheet === "leverage" && <MobileLeverageSheet open onOpenChange={closeSettings} />}
    </div>
  );
}
