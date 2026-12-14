import { Button } from "@/components/ui/button";
import { MobileSheet } from "@/components/ui/sheet";
import { useOrderFormController } from "@/features/trade/components/order-form-controller";

import { MobileTpSlEditor } from "./tp-sl-editor";

interface MobileTpSlSheetProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

/** A side is live once its price or its percentage parses above zero ("+500.00%" keeps its unit). */
function isLive(raw: string): boolean {
  return Number(raw.trim().replaceAll("%", "").replace(/^\+/, "")) > 0;
}

export function MobileTpSlSheet({ open, onOpenChange }: MobileTpSlSheetProps) {
  const { tpPrice, tpPercent, slPrice, slPercent } = useOrderFormController();
  const ready = isLive(tpPrice) || isLive(tpPercent) || isLive(slPrice) || isLive(slPercent);

  return (
    <MobileSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Take Profit / Stop Loss"
      detent="medium"
      sheet="tp-sl"
    >
      <div className="flex w-full min-w-0 flex-col">
        <MobileTpSlEditor />
        <div className="sticky bottom-0 mt-4 border-t border-border/40 pt-3">
          <Button
            variant="cta"
            size="cta"
            disabled={!ready}
            onClick={() => {
              onOpenChange(false);
            }}
            className="w-full"
          >
            Save
          </Button>
        </div>
      </div>
    </MobileSheet>
  );
}
