import { useState } from "react";

import { useOrderFormController } from "@/features/trade/components/order-form-controller-context";

import { MOBILE_CHIP_CLASS } from "./order-form-shared";
import { MobileTpSlSheet } from "./tp-sl-sheet";

const ROW_CHIP_CLASS = `${MOBILE_CHIP_CLASS} w-full min-w-0 truncate`;
const TOGGLE_CHIP_CLASS = `${ROW_CHIP_CLASS} aria-checked:bg-(--selected-fill) aria-checked:shadow-(--selected-shadow)`;
const STACK_CLASS = "grid w-full min-w-0 grid-cols-2 items-center gap-1.5";
const STATE_CLASS = "text-[length:var(--text-label)] tabular-nums text-foreground";
const TP_SL_LABEL_CLASS =
  "text-[length:var(--text-label)] font-semibold uppercase tracking-(--tracking-label)";

/** The chip prints a state token only when a level is set; unset stays blank. */
function tpSlState(tpPrice: string, slPrice: string): string {
  const hasTp = tpPrice.length > 0;
  const hasSl = slPrice.length > 0;
  if (hasTp && hasSl) return "TP · SL";
  if (hasTp) return "TP";
  if (hasSl) return "SL";
  return "";
}

export function MobileRiskSection() {
  const {
    signingDisabled,
    reduceOnly,
    setReduceOnly,
    tpSlEnabled,
    setTpSlEnabled,
    tpPrice,
    slPrice,
  } = useOrderFormController();
  const [tpSlOpen, setTpSlOpen] = useState(false);
  const state = tpSlState(tpPrice, slPrice);

  return (
    <div className="w-full min-w-0">
      <fieldset disabled={signingDisabled} className={STACK_CLASS}>
        <button
          type="button"
          // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- chip surface carries the toggle state; a native box cannot host it
          role="checkbox"
          aria-checked={reduceOnly}
          data-active={reduceOnly || undefined}
          onClick={() => {
            setReduceOnly(!reduceOnly);
          }}
          className={TOGGLE_CHIP_CLASS}
        >
          Reduce Only
        </button>

        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={tpSlOpen}
          aria-label={state === "" ? "TP/SL" : `TP/SL ${state}`}
          data-active={tpSlEnabled || tpPrice !== "" || slPrice !== ""}
          onClick={() => {
            setTpSlEnabled(true);
            setTpSlOpen(true);
          }}
          className={ROW_CHIP_CLASS}
        >
          <span className={TP_SL_LABEL_CLASS}>TP/SL</span>
          {state !== "" && <span className={STATE_CLASS}>{state}</span>}
        </button>
      </fieldset>

      {tpSlOpen && <MobileTpSlSheet open onOpenChange={setTpSlOpen} />}
    </div>
  );
}
