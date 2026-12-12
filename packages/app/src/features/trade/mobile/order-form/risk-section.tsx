import { Checkbox } from "@/components/ui/checkbox";
import { useOrderFormController } from "@/features/trade/components/order-form-controller";

import { useMobileFieldHost } from "./order-form-shared";
import { MobileTpSlEditor } from "./tp-sl-editor";

const LABEL_CLASS =
  "text-[12px] font-medium uppercase tracking-(--tracking-label) text-muted-foreground";
const ROW_CLASS =
  "hit-area flex min-h-[40px] w-full cursor-pointer items-center gap-2 rounded-control px-1 [&>[aria-hidden]]:size-[20px] [&>[aria-hidden]>svg]:size-[12px]";

export function MobileRiskSection() {
  const {
    signingDisabled,
    reduceOnly,
    setReduceOnly,
    tpSlEnabled,
    setTpSlEnabled,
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
    <div ref={rootRef} className="w-full min-w-0 border-t border-border/40 pt-2">
      <fieldset disabled={signingDisabled} className="flex w-full min-w-0 flex-col gap-2">
        <Checkbox checked={reduceOnly} onCheckedChange={setReduceOnly} className={ROW_CLASS}>
          <span className={LABEL_CLASS}>Reduce Only</span>
        </Checkbox>

        <Checkbox checked={tpSlEnabled} onCheckedChange={setTpSlEnabled} className={ROW_CLASS}>
          <span className={LABEL_CLASS}>Take Profit / Stop Loss</span>
        </Checkbox>

        <MobileTpSlEditor />
      </fieldset>
    </div>
  );
}
