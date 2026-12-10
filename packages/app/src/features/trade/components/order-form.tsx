import { cn } from "cn";

import { UnifiedAccountSummary } from "./unified-account-summary";
import { Surface } from "@/components/surface/surface";
import { OrderFormLeverage } from "./order-form-leverage";
import { OrderFormFields } from "./order-form-fields";
import { OrderFormSummary } from "./order-form-summary";
import { useOrderFormState } from "./order-form-state";
import { canPlace } from "./order-form-derivations";

interface OrderFormProps {
  symbol: string;
  assetIndex: number;
  markPrice?: number;
  /** `flow` lets the page scroll the form and pin the CTA to the region's scrollport. */
  variant?: "fill" | "flow";
}

export function OrderForm({ symbol, assetIndex, markPrice = 0, variant = "fill" }: OrderFormProps) {
  const {
    adjustLeverageOpen,
    setAdjustLeverageOpen,
    marginModeOpen,
    setMarginModeOpen,
    setOverrideLeverage,
    setOverrideMarginMode,
    effectiveLeverage,
    effectiveMarginMode,
    szDecimals,
    maxLeverage,
    normalizedSymbol,
    currentAssetPosition,
    currentLeverageFromChain,
    currentMarginTypeFromChain,
    side,
    setSide,
    orderType,
    setOrderType,
    size,
    setSize,
    price,
    setPrice,
    priceInvalid,
    setPriceInvalid,
    setSizeAsset,
    usablePrice,
    orderValue,
    marginRequired,
    tpSlEnabled,
    setTpSlEnabled,
    tpPrice,
    tpPercent,
    slPrice,
    slPercent,
    handleTpPercentChange,
    handleTpPriceChange,
    handleSlPercentChange,
    handleSlPriceChange,
    reduceOnly,
    setReduceOnly,
    showTpSl,
    sizeAssetOptions,
    safeSizeAsset,
    effectiveBalance,
    handlePlaceOrder,
    isPending,
    signingDisabled,
  } = useOrderFormState({ symbol, markPrice });

  const orderCanPlace = canPlace({ signingDisabled, size, usablePrice, orderType, price });

  return (
    <Surface
      surfaceRole="card"
      radius="panel"
      className={cn("min-w-0 flex flex-col", variant === "fill" && "h-full min-h-0")}
    >
      <div
        className={cn(
          "flex min-h-0 flex-col gap-stack p-panel-rail pb-0! @container",
          variant === "fill" && "flex-1 overflow-y-auto",
        )}
      >
        {signingDisabled && (
          <p className="shrink-0 py-1 type-label text-muted-foreground">
            Read-only view — trading is disabled while inspecting another account.
          </p>
        )}
        <OrderFormLeverage
          signingDisabled={signingDisabled}
          effectiveMarginMode={effectiveMarginMode}
          effectiveLeverage={effectiveLeverage}
          onMarginModeOpenChange={setMarginModeOpen}
          onAdjustLeverageOpenChange={setAdjustLeverageOpen}
          adjustLeverageOpen={adjustLeverageOpen}
          marginModeOpen={marginModeOpen}
          currentLeverage={currentLeverageFromChain}
          currentMarginMode={currentMarginTypeFromChain}
          maxLeverage={maxLeverage}
          assetIndex={assetIndex}
          symbol={symbol}
          hasPosition={currentAssetPosition !== undefined}
          onConfirmLeverage={setOverrideLeverage}
          onConfirmMarginMode={setOverrideMarginMode}
        />

        <OrderFormFields
          disabled={signingDisabled}
          orderType={orderType}
          onOrderTypeChange={setOrderType}
          side={side}
          onSideChange={setSide}
          price={price}
          onPriceChange={(value) => {
            setPrice(value);
            setPriceInvalid(false);
          }}
          priceInvalid={priceInvalid}
          size={size}
          onSizeChange={setSize}
          effectiveBalance={effectiveBalance}
          effectiveLeverage={effectiveLeverage}
          sizeAssetOptions={sizeAssetOptions}
          safeSizeAsset={safeSizeAsset}
          onSizeAssetChange={setSizeAsset}
          szDecimals={szDecimals}
          normalizedSymbol={normalizedSymbol}
          usablePrice={usablePrice}
          reduceOnly={reduceOnly}
          onReduceOnlyChange={(checked) => {
            setReduceOnly(checked);
            if (checked) setTpSlEnabled(false);
          }}
          tpSlEnabled={tpSlEnabled}
          onTpSlEnabledChange={(enabled) => {
            setTpSlEnabled(enabled);
            if (enabled) setReduceOnly(false);
          }}
          showTpSl={showTpSl}
          tpPrice={tpPrice}
          tpPercent={tpPercent}
          slPrice={slPrice}
          slPercent={slPercent}
          onTpPriceChange={handleTpPriceChange}
          onTpPercentChange={handleTpPercentChange}
          onSlPriceChange={handleSlPriceChange}
          onSlPercentChange={handleSlPercentChange}
          accountSummary={<UnifiedAccountSummary />}
        />
      </div>

      <div
        className={cn(
          "shrink-0 p-panel-rail @container",
          variant === "flow" &&
            "sticky bottom-0 z-(--z-local) bg-(--surface-fill) backdrop-blur-(--material-blur)",
        )}
      >
        <OrderFormSummary
          orderValue={orderValue}
          marginRequired={marginRequired}
          sizeAsset={safeSizeAsset}
          canPlace={orderCanPlace}
          isPending={isPending}
          onPlaceOrder={handlePlaceOrder}
        />
      </div>
    </Surface>
  );
}
