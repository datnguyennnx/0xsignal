import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useOrderFormController } from "@/features/trade/components/order-form-controller";

import { useMobileFieldHost } from "./order-form-shared";

const TPSL_COPY = {
  tp: {
    section: "Take Profit",
    priceLabel: "Take profit price",
    percentLabel: "Take profit gain percent",
    percentCaption: "Gain",
  },
  sl: {
    section: "Stop Loss",
    priceLabel: "Stop loss price",
    percentLabel: "Stop loss percent",
    percentCaption: "Loss",
  },
} as const;

const SECTION_CLASS = "text-[length:var(--text-data)] font-semibold text-foreground";
const CAPTION_CLASS =
  "text-[length:var(--text-label)] font-medium uppercase tracking-(--tracking-label) text-muted-foreground";
const FIELD_CLASS = "min-w-0 px-3 text-[length:var(--text-data)] tabular-nums";
// The large control step keeps the pair roomy; the input's hit-frame owns the touch floor.
const PAIR_CLASS =
  "grid w-full min-w-0 grid-cols-[1.6fr_1fr] gap-2 [--control-h:var(--control-h-lg)]";

interface TpSlRowProps {
  readonly kind: "tp" | "sl";
  readonly price: string;
  readonly percent: string;
  readonly onPriceChange: (value: string) => void;
  readonly onPercentChange: (value: string) => void;
}

function TpSlRow({ kind, price, percent, onPriceChange, onPercentChange }: TpSlRowProps) {
  const copy = TPSL_COPY[kind];
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <h3 className={SECTION_CLASS}>{copy.section}</h3>
      <div className={PAIR_CLASS}>
        <div className="flex min-w-0 flex-col gap-1">
          <span className={CAPTION_CLASS}>Price</span>
          <Input
            type="number"
            inputMode="decimal"
            aria-label={copy.priceLabel}
            value={price}
            onChange={(event) => {
              onPriceChange(event.target.value);
            }}
            placeholder="0.00"
            className={FIELD_CLASS}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className={CAPTION_CLASS}>{copy.percentCaption}</span>
          <div className="relative flex w-full min-w-0 items-center">
            <Input
              type="number"
              inputMode="decimal"
              aria-label={copy.percentLabel}
              value={percent}
              onChange={(event) => {
                onPercentChange(event.target.value);
              }}
              placeholder="0.00"
              className={`${FIELD_CLASS} pr-7`}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3 text-[length:var(--text-data)] text-muted-foreground"
            >
              %
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MobileTpSlEditor() {
  const {
    tpSlEnabled,
    setTpSlEnabled,
    tpPrice,
    tpPercent,
    slPrice,
    slPercent,
    handleTpPriceChange,
    handleTpPercentChange,
    handleSlPriceChange,
    handleSlPercentChange,
  } = useOrderFormController();

  const rootRef = useMobileFieldHost({
    handleTpPriceChange,
    handleTpPercentChange,
    handleSlPriceChange,
    handleSlPercentChange,
  });

  return (
    <div ref={rootRef} className="flex w-full min-w-0 flex-col gap-3">
      <div className="flex w-full min-w-0 items-center justify-between gap-3">
        <p className="min-w-0 text-[length:var(--text-label)] text-muted-foreground">
          Optional exit levels for this order
        </p>
        <Checkbox
          checked={tpSlEnabled}
          onCheckedChange={setTpSlEnabled}
          className="hit-area shrink-0"
        >
          <span className="text-[length:var(--text-label)] font-medium text-foreground">
            Enable TP/SL
          </span>
        </Checkbox>
      </div>
      <fieldset disabled={!tpSlEnabled} className="flex w-full min-w-0 flex-col gap-3">
        <TpSlRow
          kind="tp"
          price={tpPrice}
          percent={tpPercent}
          onPriceChange={handleTpPriceChange}
          onPercentChange={handleTpPercentChange}
        />
        <TpSlRow
          kind="sl"
          price={slPrice}
          percent={slPercent}
          onPriceChange={handleSlPriceChange}
          onPercentChange={handleSlPercentChange}
        />
      </fieldset>
    </div>
  );
}
