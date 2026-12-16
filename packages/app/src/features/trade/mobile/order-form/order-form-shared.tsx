import { useEffect, useId, useRef, type RefObject } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MobileSelect } from "@/components/ui/native-select";
import { Slider } from "@/components/ui/slider";
import { Toggle } from "@/components/ui/toggle";
import { formatAxis, formatCompactUsd } from "@/core/utils/formatters";
import { QUOTE_ASSET } from "@/core/utils/hyperliquid";
import { MARGIN_BUFFER } from "@/features/trade/utils/trade-math";

type OrderSide = "buy" | "sell";
type OrderType = "market" | "limit";

const SIZE_STOPS = [0, 25, 50, 75, 100] as const;

interface MobileFieldChangeHandlers {
  readonly setSize?: (size: string) => void;
  readonly setPrice?: (price: string) => void;
  readonly setPriceInvalid?: (invalid: boolean) => void;
  readonly handleTpPriceChange?: (value: string) => void;
  readonly handleTpPercentChange?: (value: string) => void;
  readonly handleSlPriceChange?: (value: string) => void;
  readonly handleSlPercentChange?: (value: string) => void;
}

/** Zero-layout hosts leave React's change events unheard; forward the value to the same setters. */
export function useMobileFieldHost(
  handlers: MobileFieldChangeHandlers,
): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  const handlersRef = useRef(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  useEffect(() => {
    const root = ref.current;
    if (root === null) return () => {};
    const onChange = (event: Event): void => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement)) return;
      if (target.type === "checkbox" || target.type === "radio" || target.type === "range") return;

      const id = target.getAttribute("id");
      const labelElement =
        id === null
          ? undefined
          : Array.from(root.querySelectorAll("label")).find(
              (label) => label.getAttribute("for") === id,
            );
      const label = labelElement?.textContent?.trim() ?? target.getAttribute("aria-label") ?? "";

      if (label.startsWith("Size (")) {
        handlersRef.current.setSize?.(target.value);
      } else if (label === "Price") {
        handlersRef.current.setPrice?.(target.value);
        handlersRef.current.setPriceInvalid?.(false);
      } else if (label === "Take profit price") {
        handlersRef.current.handleTpPriceChange?.(target.value);
      } else if (label === "Take profit gain percent") {
        handlersRef.current.handleTpPercentChange?.(target.value);
      } else if (label === "Stop loss price") {
        handlersRef.current.handleSlPriceChange?.(target.value);
      } else if (label === "Stop loss percent") {
        handlersRef.current.handleSlPercentChange?.(target.value);
      }
    };
    root.addEventListener("change", onChange);
    return () => {
      root.removeEventListener("change", onChange);
    };
  }, [ref]);

  return ref;
}

interface SideToggleProps {
  readonly side: OrderSide;
  readonly onSideChange: (side: OrderSide) => void;
}

export function MobileSideToggle({ side, onSideChange }: SideToggleProps) {
  return (
    <fieldset
      aria-label="Order side"
      className="grid w-full min-w-0 grid-cols-2 gap-0.5 rounded-full bg-(--option-card-bg) p-[1px]"
    >
      <Toggle
        pressed={side === "buy"}
        onPressedChange={() => {
          onSideChange("buy");
        }}
        surfaceRole="none"
        className="relative z-10 hit-area h-[36px] cursor-pointer rounded-full text-[length:var(--text-data)] font-semibold text-muted-foreground uppercase tracking-(--tracking-label) transition-[background-color,color,box-shadow] duration-(--dur-fast) ease-standard aria-pressed:bg-(--selected-fill) aria-pressed:text-trade-up aria-pressed:shadow-(--selected-shadow) [--focus-color:var(--trade-up)]"
      >
        Buy
      </Toggle>
      <Toggle
        pressed={side === "sell"}
        onPressedChange={() => {
          onSideChange("sell");
        }}
        surfaceRole="none"
        className="relative z-10 hit-area h-[36px] cursor-pointer rounded-full text-[length:var(--text-data)] font-semibold text-muted-foreground uppercase tracking-(--tracking-label) transition-[background-color,color,box-shadow] duration-(--dur-fast) ease-standard aria-pressed:bg-(--selected-fill) aria-pressed:text-destructive aria-pressed:shadow-(--selected-shadow) [--focus-color:var(--destructive)]"
      >
        Sell
      </Toggle>
    </fieldset>
  );
}

interface OrderTypeSelectProps {
  readonly orderType: OrderType;
  readonly onOrderTypeChange: (orderType: OrderType) => void;
  readonly disabled?: boolean;
}

const ORDER_TYPE_OPTIONS: readonly { readonly value: OrderType; readonly label: string }[] = [
  { value: "market", label: "Market" },
  { value: "limit", label: "Limit" },
];

export const MOBILE_CHIP_CLASS =
  "hit-area focus-ring motion-control press select-none inline-flex h-(--ctl-lg) min-w-0 shrink-0 items-center justify-center gap-1 rounded-md bg-(--option-card-bg) px-2.5 text-[length:var(--text-data)] font-semibold tabular-nums text-foreground";

export function MobileOrderTypeSelect({
  orderType,
  onOrderTypeChange,
  disabled = false,
}: OrderTypeSelectProps) {
  return (
    <MobileSelect
      label="Order type"
      value={orderType}
      options={ORDER_TYPE_OPTIONS}
      onChange={(next) => {
        onOrderTypeChange(next === "limit" ? "limit" : "market");
      }}
      disabled={disabled}
      className="h-control max-w-full shrink-0 text-[length:var(--text-data)]"
    />
  );
}

interface PriceFieldProps {
  readonly orderType: OrderType;
  readonly price: string;
  readonly onPriceChange: (price: string) => void;
  readonly invalid?: boolean;
}

export function MobilePriceField({
  orderType,
  price,
  onPriceChange,
  invalid = false,
}: PriceFieldProps) {
  const market = orderType === "market";
  return (
    <div className="flex min-h-(--hit-min) min-w-0 flex-1 items-center">
      <Input
        bare
        aria-label="Price"
        type={market ? "text" : "number"}
        inputMode="decimal"
        disabled={market}
        value={market ? "" : price}
        onChange={(event) => {
          onPriceChange(event.target.value);
        }}
        placeholder={market ? "Market price" : "0.00"}
        className={`hit-area h-[32px] w-full min-w-0 rounded-control bg-(--well-fill) px-1.5 tabular-nums disabled:opacity-100 disabled:text-muted-foreground ${
          market
            ? "text-[length:var(--text-title-lg)] leading-(--line-height-title-lg)"
            : "text-[length:var(--text-title)] leading-(--line-height-title)"
        }`}
        aria-invalid={invalid}
      />
    </div>
  );
}

interface SizeFieldProps {
  readonly size: string;
  readonly onSizeChange: (size: string) => void;
  readonly effectiveBalance: number;
  readonly effectiveLeverage: number;
  readonly safeSizeAsset: string;
  readonly sizeAssetOptions: readonly { value: string; label: string }[];
  readonly onSizeAssetChange: (asset: string) => void;
}

// Derived from size so it cannot go stale when leverage or balance changes.
function deriveSliderPercent(size: string, maxNotional: number): number {
  if (!(maxNotional > 0) || !(Number(size) > 0)) return 0;
  return Math.min(100, Math.round((Number(size) / maxNotional) * 100));
}

export function MobileSizeField({
  size,
  onSizeChange,
  effectiveBalance,
  effectiveLeverage,
  safeSizeAsset,
  sizeAssetOptions,
  onSizeAssetChange,
}: SizeFieldProps) {
  const sizeId = useId();
  const maxNotional = effectiveBalance * effectiveLeverage * MARGIN_BUFFER;
  const sliderPercent = deriveSliderPercent(size, maxNotional);
  const options =
    sizeAssetOptions.length > 0
      ? sizeAssetOptions
      : [{ value: safeSizeAsset, label: safeSizeAsset }];

  const applyPercent = (pct: number) => {
    if (effectiveBalance <= 0 || effectiveLeverage <= 0) {
      onSizeChange("0.00");
    } else {
      onSizeChange(((maxNotional * pct) / 100).toFixed(2));
    }
  };

  return (
    <>
      <div className="flex w-full min-w-0 flex-col gap-1">
        <Label
          htmlFor={sizeId}
          className="text-[length:var(--text-label)] font-normal uppercase tracking-(--tracking-label) text-muted-foreground"
        >
          Size ({safeSizeAsset})
        </Label>
        <div className="flex w-full min-w-0 items-center gap-1.5">
          <div className="flex min-h-(--hit-min) min-w-0 flex-1 items-center">
            <Input
              bare
              id={sizeId}
              type="number"
              inputMode="decimal"
              value={size}
              onChange={(event) => {
                onSizeChange(event.target.value);
              }}
              placeholder="0.00"
              className="hit-area h-[32px] min-w-0 rounded-control bg-(--well-fill) px-1.5 text-[length:var(--text-title-lg)] leading-(--line-height-title-lg) tabular-nums"
            />
          </div>
          <MobileSelect
            label="Size asset"
            value={safeSizeAsset}
            options={options}
            onChange={onSizeAssetChange}
            className="h-[32px] w-[64px] px-1.5 text-[length:var(--text-data)]"
          />
        </div>
      </div>

      <div className="flex w-full min-w-0 flex-col gap-1">
        <Slider
          value={[sliderPercent]}
          onValueChange={(value) => {
            applyPercent(typeof value === "number" ? value : (value[0] ?? 0));
          }}
          min={0}
          max={100}
          step={25}
          aria-label="Order size"
          title="Order size"
        />
        <div
          aria-hidden="true"
          className="flex w-full justify-between text-[length:var(--text-label)] tabular-nums text-muted-foreground"
        >
          {SIZE_STOPS.map((pct) => (
            <span key={pct}>{pct}</span>
          ))}
        </div>
      </div>
    </>
  );
}

interface CostRowsProps {
  readonly balance: number;
  readonly sizeAsset: string;
}

export function MobileCostRows({ balance, sizeAsset }: CostRowsProps) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-1">
      <div className="flex min-w-0 items-baseline justify-between gap-inline">
        <span className="shrink-0 text-[length:var(--text-label)] text-muted-foreground">
          Available
        </span>
        <span className="min-w-0 whitespace-nowrap text-right text-[length:var(--text-title)] font-medium tabular-nums text-foreground">
          {sizeAsset === QUOTE_ASSET
            ? formatCompactUsd(balance)
            : `${formatAxis(balance)} ${sizeAsset}`}
        </span>
      </div>
      <div className="flex min-w-0 items-baseline justify-between gap-inline">
        <span className="shrink-0 text-[length:var(--text-label)] text-muted-foreground">
          Est. fee
        </span>
        <span className="whitespace-nowrap text-[length:var(--text-title)] font-medium tabular-nums text-muted-foreground">
          —
        </span>
      </div>
    </div>
  );
}

export function MobileSigningNotice({ disabled }: { readonly disabled: boolean }) {
  if (!disabled) return null;
  return (
    <p className="shrink-0 py-0.5 type-label text-muted-foreground">
      Read-only view — trading is disabled while inspecting another account.
    </p>
  );
}
