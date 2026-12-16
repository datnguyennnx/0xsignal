import type { ReactNode } from "react";
import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toggle } from "@/components/ui/toggle";
import { Surface } from "@/components/surface/surface";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QUOTE_ASSET } from "@/core/utils/hyperliquid";
import { formatAxis, formatCompactUsd } from "@/core/utils/formatters";
import type { SizeAssetOption } from "./order-form-derivations";
import { OrderSizeField } from "./order-size-field";

interface OrderFormFieldsProps {
  disabled?: boolean;
  orderType: "market" | "limit";
  onOrderTypeChange: (orderType: "market" | "limit") => void;
  side: "buy" | "sell";
  onSideChange: (side: "buy" | "sell") => void;
  price: string;
  onPriceChange: (price: string) => void;
  priceInvalid: boolean;
  size: string;
  onSizeChange: (size: string) => void;
  effectiveBalance: number;
  effectiveLeverage: number;
  sizeAssetOptions: SizeAssetOption[];
  safeSizeAsset: string;
  onSizeAssetChange: (asset: string) => void;
  szDecimals: number;
  normalizedSymbol: string;
  usablePrice: number;
  reduceOnly: boolean;
  onReduceOnlyChange: (checked: boolean) => void;
  tpSlEnabled: boolean;
  onTpSlEnabledChange: (enabled: boolean) => void;
  showTpSl: boolean;
  tpPrice: string;
  tpPercent: string;
  slPrice: string;
  slPercent: string;
  onTpPriceChange: (value: string) => void;
  onTpPercentChange: (value: string) => void;
  onSlPriceChange: (value: string) => void;
  onSlPercentChange: (value: string) => void;
  showRiskControls?: boolean;
  accountSummary?: ReactNode;
}

interface TpSlPriceRowProps {
  kind: "tp" | "sl";
  price: string;
  percent: string;
  onPriceChange: (value: string) => void;
  onPercentChange: (value: string) => void;
}

const TPSL_LABELS = {
  tp: {
    pricePlaceholder: "TP Price",
    percentPlaceholder: "Gain",
    priceLabel: "Take profit price",
    percentLabel: "Take profit gain percent",
  },
  sl: {
    pricePlaceholder: "SL Price",
    percentPlaceholder: "Loss",
    priceLabel: "Stop loss price",
    percentLabel: "Stop loss percent",
  },
} as const;

function TpSlPriceRow({ kind, price, percent, onPriceChange, onPercentChange }: TpSlPriceRowProps) {
  const labels = TPSL_LABELS[kind];
  const priceId = useId();
  const percentId = useId();
  return (
    <div className="flex flex-wrap items-center gap-inline">
      <div className="min-w-0 grow basis-20">
        <label htmlFor={priceId} className="sr-only">
          {labels.priceLabel}
        </label>
        <Input
          id={priceId}
          type="number"
          value={price}
          onChange={(e) => {
            onPriceChange(e.target.value);
          }}
          placeholder={labels.pricePlaceholder}
          className="tabular-nums"
        />
      </div>
      <div className="flex items-center gap-inline @max-[14rem]:w-full @max-[14rem]:justify-end">
        <label htmlFor={percentId} className="sr-only">
          {labels.percentLabel}
        </label>
        <Input
          id={percentId}
          type="number"
          value={percent}
          onChange={(e) => {
            onPercentChange(e.target.value);
          }}
          placeholder={labels.percentPlaceholder}
          className="w-[clamp(3.25rem,4vw,5rem)] text-center tabular-nums"
        />
        <span className="type-label text-muted-foreground shrink-0">%</span>
      </div>
    </div>
  );
}

export function OrderFormFields({
  disabled = false,
  orderType,
  onOrderTypeChange,
  side,
  onSideChange,
  price,
  onPriceChange,
  priceInvalid,
  size,
  onSizeChange,
  effectiveBalance,
  effectiveLeverage,
  sizeAssetOptions,
  safeSizeAsset,
  onSizeAssetChange,
  szDecimals,
  normalizedSymbol,
  usablePrice,
  reduceOnly,
  onReduceOnlyChange,
  tpSlEnabled,
  onTpSlEnabledChange,
  showTpSl,
  tpPrice,
  tpPercent,
  slPrice,
  slPercent,
  onTpPriceChange,
  onTpPercentChange,
  onSlPriceChange,
  onSlPercentChange,
  showRiskControls = true,
  accountSummary,
}: OrderFormFieldsProps) {
  const priceId = useId();
  return (
    <fieldset
      disabled={disabled}
      aria-disabled={disabled}
      className="flex min-w-0 shrink-0 flex-col gap-stack"
    >
      <Tabs
        value={orderType}
        onValueChange={(value: unknown) => {
          if (value === "market" || value === "limit") onOrderTypeChange(value);
        }}
        className="shrink-0"
      >
        <TabsList variant="line" className="w-full gap-inline p-0">
          {(["market", "limit"] as const).map((type) => (
            <TabsTrigger
              key={type}
              value={type}
              variant="text"
              className="flex-1 truncate uppercase tracking-(--tracking-label)"
            >
              {type === "market" ? "Market" : "Limit"}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Surface surfaceRole="well" radius="control" className="relative flex gap-(--control-gap)">
        <Toggle
          pressed={side === "buy"}
          onPressedChange={() => {
            onSideChange("buy");
          }}
          surfaceRole="none"
          className="relative z-10 flex-1 cursor-pointer bg-(--option-card-bg) font-semibold uppercase tracking-(--tracking-label) transition-[background-color,box-shadow] duration-(--dur-fast) ease-standard hover:bg-(--control-hover-bg) aria-pressed:shadow-(--selected-shadow) active:brightness-90 [--focus-color:var(--trade-up)] @max-[14rem]:px-1"
        >
          <span className={side === "buy" ? "text-trade-up" : "text-muted-foreground"}>
            Buy
            <span className="hidden @min-[14rem]:inline"> / Long</span>
          </span>
        </Toggle>
        <Toggle
          pressed={side === "sell"}
          onPressedChange={() => {
            onSideChange("sell");
          }}
          surfaceRole="none"
          className="relative z-10 flex-1 cursor-pointer bg-(--option-card-bg) font-semibold uppercase tracking-(--tracking-label) transition-[background-color,box-shadow] duration-(--dur-fast) ease-standard hover:bg-(--control-hover-bg) aria-pressed:shadow-(--selected-shadow) active:brightness-90 [--focus-color:var(--destructive)] @max-[14rem]:px-1"
        >
          <span className={side === "sell" ? "text-destructive" : "text-muted-foreground"}>
            Sell
            <span className="hidden @min-[14rem]:inline"> / Short</span>
          </span>
        </Toggle>
      </Surface>

      {orderType === "limit" && (
        <div className="flex flex-col">
          <Label
            htmlFor={priceId}
            className="mb-label type-label uppercase tracking-(--tracking-label) text-muted-foreground font-normal"
          >
            Price
          </Label>
          <Input
            id={priceId}
            type="number"
            value={price}
            onChange={(e) => {
              onPriceChange(e.target.value);
            }}
            placeholder="0.00"
            className="tabular-nums"
            aria-invalid={priceInvalid}
          />
        </div>
      )}

      <div className="flex flex-col gap-field">
        <OrderSizeField
          size={size}
          onSizeChange={onSizeChange}
          effectiveBalance={effectiveBalance}
          effectiveLeverage={effectiveLeverage}
          usablePrice={usablePrice}
          szDecimals={szDecimals}
          normalizedSymbol={normalizedSymbol}
          safeSizeAsset={safeSizeAsset}
          sizeAssetOptions={sizeAssetOptions}
          onSizeAssetChange={onSizeAssetChange}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-inline">
        <span className="type-label text-muted-foreground">Available to Trade</span>
        <span className="min-w-0 text-right type-label tabular-nums text-foreground">
          {safeSizeAsset === QUOTE_ASSET
            ? formatCompactUsd(effectiveBalance)
            : `${formatAxis(effectiveBalance)} ${safeSizeAsset}`}
        </span>
      </div>

      {showRiskControls && (
        <div className="flex flex-col gap-field">
          <Checkbox checked={reduceOnly} onCheckedChange={onReduceOnlyChange}>
            <span className="type-label uppercase tracking-(--tracking-label) text-muted-foreground">
              Reduce Only
            </span>
          </Checkbox>

          <Checkbox checked={tpSlEnabled} onCheckedChange={onTpSlEnabledChange}>
            <span className="type-label uppercase tracking-(--tracking-label) text-muted-foreground">
              Take Profit / Stop Loss
            </span>
          </Checkbox>

          {showTpSl && (
            <div className="flex flex-col gap-field pl-4">
              <TpSlPriceRow
                kind="tp"
                price={tpPrice}
                percent={tpPercent}
                onPriceChange={onTpPriceChange}
                onPercentChange={onTpPercentChange}
              />
              <TpSlPriceRow
                kind="sl"
                price={slPrice}
                percent={slPercent}
                onPriceChange={onSlPriceChange}
                onPercentChange={onSlPercentChange}
              />
            </div>
          )}
        </div>
      )}

      {accountSummary !== undefined && <div className="min-w-0 shrink-0">{accountSummary}</div>}
    </fieldset>
  );
}
