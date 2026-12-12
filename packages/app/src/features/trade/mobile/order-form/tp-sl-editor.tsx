import { useId } from "react";

import { Input } from "@/components/ui/input";
import { useOrderFormController } from "@/features/trade/components/order-form-controller";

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

const FIELD_CLASS = "h-[40px] min-h-[40px] w-full min-w-0 text-[14px] tabular-nums";

interface TpSlPriceRowProps {
  readonly kind: "tp" | "sl";
  readonly price: string;
  readonly percent: string;
  readonly onPriceChange: (value: string) => void;
  readonly onPercentChange: (value: string) => void;
}

function TpSlPriceRow({ kind, price, percent, onPriceChange, onPercentChange }: TpSlPriceRowProps) {
  const labels = TPSL_LABELS[kind];
  const priceId = useId();
  const percentId = useId();
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <div className="w-full min-w-0">
        <label htmlFor={priceId} className="flex min-h-(--hit-min) w-full min-w-0 items-center">
          <span className="sr-only">{labels.priceLabel}</span>
          <Input
            id={priceId}
            type="number"
            value={price}
            onChange={(event) => {
              onPriceChange(event.target.value);
            }}
            placeholder={labels.pricePlaceholder}
            className={FIELD_CLASS}
          />
        </label>
      </div>
      <div className="flex w-full min-w-0 items-center gap-1.5">
        <label htmlFor={percentId} className="flex min-h-(--hit-min) min-w-0 flex-1 items-center">
          <span className="sr-only">{labels.percentLabel}</span>
          <Input
            id={percentId}
            type="number"
            value={percent}
            onChange={(event) => {
              onPercentChange(event.target.value);
            }}
            placeholder={labels.percentPlaceholder}
            className={`${FIELD_CLASS} min-w-0 flex-1 text-center`}
          />
        </label>
        <span className="text-[12px] shrink-0 text-muted-foreground">%</span>
      </div>
    </div>
  );
}

export function MobileTpSlEditor() {
  const {
    showTpSl,
    tpPrice,
    tpPercent,
    slPrice,
    slPercent,
    handleTpPriceChange,
    handleTpPercentChange,
    handleSlPriceChange,
    handleSlPercentChange,
  } = useOrderFormController();

  if (!showTpSl) return null;

  return (
    <div className="flex w-full min-w-0 flex-col gap-2 pt-2">
      <TpSlPriceRow
        kind="tp"
        price={tpPrice}
        percent={tpPercent}
        onPriceChange={handleTpPriceChange}
        onPercentChange={handleTpPercentChange}
      />
      <TpSlPriceRow
        kind="sl"
        price={slPrice}
        percent={slPercent}
        onPriceChange={handleSlPriceChange}
        onPercentChange={handleSlPercentChange}
      />
    </div>
  );
}
