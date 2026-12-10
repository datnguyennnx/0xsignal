import type { ChangeEvent } from "react";
import { useId } from "react";
import { clamp } from "@/core/utils/clamp";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { formatOrderSize, MARGIN_BUFFER } from "../utils/trade-math";
import type { SizeAssetOption } from "./order-form-derivations";

interface OrderSizeFieldProps {
  size: string;
  onSizeChange: (size: string) => void;
  effectiveBalance: number;
  effectiveLeverage: number;
  usablePrice: number;
  szDecimals: number;
  normalizedSymbol: string;
  safeSizeAsset: string;
  sizeAssetOptions: SizeAssetOption[];
  onSizeAssetChange: (asset: string) => void;
}

// Derived from size so it cannot go stale when leverage or balance changes.
function deriveSliderPercent(size: string, maxNotional: number): number {
  if (!(maxNotional > 0) || !(Number(size) > 0)) return 0;
  return Math.min(100, Math.round((Number(size) / maxNotional) * 100));
}

function formatAssetQty(
  size: string,
  usablePrice: number,
  szDecimals: number,
  normalizedSymbol: string,
): string | null {
  if (!usablePrice || !Number(size)) return null;
  return `${formatOrderSize(Number(size) / usablePrice, szDecimals)} ${normalizedSymbol}`;
}

export function OrderSizeField({
  size,
  onSizeChange,
  effectiveBalance,
  effectiveLeverage,
  usablePrice,
  szDecimals,
  normalizedSymbol,
  safeSizeAsset,
  sizeAssetOptions,
  onSizeAssetChange,
}: OrderSizeFieldProps) {
  const maxNotional = effectiveBalance * effectiveLeverage * MARGIN_BUFFER;
  const sliderPercent = deriveSliderPercent(size, maxNotional);
  const assetQtyDisplay = formatAssetQty(size, usablePrice, szDecimals, normalizedSymbol);
  const sizeId = useId();

  const applyPercent = (pct: number) => {
    if (effectiveBalance <= 0 || effectiveLeverage <= 0) {
      onSizeChange("0.00");
    } else {
      onSizeChange(((maxNotional * pct) / 100).toFixed(2));
    }
  };

  const handleSliderCommit = (value: number | readonly number[]) => {
    const pct = typeof value === "number" ? value : (value[0] ?? 0);
    applyPercent(pct);
  };

  const handlePctInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const pct = clamp(Number(raw) || 0, 0, 100);
    applyPercent(pct);
  };

  const handleSizeChange = (e: ChangeEvent<HTMLInputElement>) => {
    onSizeChange(e.target.value);
  };

  return (
    <>
      <div className="flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-inline mb-label">
          <Label
            htmlFor={sizeId}
            className="type-label uppercase tracking-(--tracking-label) text-muted-foreground font-normal"
          >
            Size ({safeSizeAsset})
          </Label>
          {sizeAssetOptions.length > 1 && (
            <NativeSelect
              aria-label="Size asset"
              value={safeSizeAsset}
              onChange={(e) => {
                onSizeAssetChange(e.target.value);
              }}
              wrapperClassName="min-w-0"
              className="w-[clamp(3.25rem,4vw,5rem)] text-muted-foreground"
            >
              {sizeAssetOptions.map((opt) => (
                <NativeSelectOption key={opt.value} value={opt.value}>
                  {opt.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </div>
        <Input
          id={sizeId}
          type="number"
          value={size}
          onChange={handleSizeChange}
          placeholder="0.00"
          className="w-full tabular-nums"
        />
        {assetQtyDisplay !== null && (
          <p className="mt-1 type-data text-muted-foreground tabular-nums text-right">
            → {assetQtyDisplay}
          </p>
        )}
      </div>

      <div className="flex items-center gap-(--control-gap) @max-[15rem]:flex-col @max-[15rem]:items-stretch">
        <Slider
          value={[sliderPercent]}
          onValueChange={handleSliderCommit}
          min={0}
          max={100}
          step={1}
          aria-label="Order size"
          title="Order size"
          className="min-w-0 flex-1 **:data-[slot=slider-track]:hover:bg-(--control-hover-bg)"
        />
        <div className="flex shrink-0 items-center gap-(--control-gap) @max-[15rem]:justify-end">
          <Input
            type="number"
            min={0}
            max={100}
            value={sliderPercent}
            onChange={handlePctInputChange}
            aria-label="Size percentage"
            className="w-[clamp(3.25rem,4vw,5rem)] text-center tabular-nums"
          />
          <span className="type-label text-muted-foreground shrink-0">%</span>
        </div>
      </div>
    </>
  );
}
