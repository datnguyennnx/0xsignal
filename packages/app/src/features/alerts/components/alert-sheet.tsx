import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  Dialog,
  DialogBody,
  DialogCloseButton,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTitleRow,
} from "@/components/ui/dialog";
import { useHyperliquidMeta } from "@/features/trade/hooks/use-hyperliquid-meta";

import { useCreateAlert } from "../hooks/use-alert-mutations";
import { deriveSheet, initialSheetValues } from "../lib/alert-sheet-model";
import { usePricePreview } from "../lib/preview";
import { buildSheetRule, shiftPriceByPercent, type SheetFormValues } from "../lib/rule-build";

import { FullAlertFooter } from "./full-alert-footer";
import { FullAlertForm } from "./full-alert-form";
import { QuickAlertFields } from "./quick-alert-fields";
import { QuickAlertFooter } from "./quick-alert-footer";

interface AlertSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultSymbol?: string;
  defaultPrice?: number | undefined;
  variant?: "quick" | "full";
  /** Total rules the account already holds; the budget applies to the quick path. */
  ruleCount?: number;
}

export function AlertSheet({
  open,
  onOpenChange,
  defaultSymbol,
  defaultPrice,
  variant = "full",
  ruleCount = 0,
}: AlertSheetProps) {
  const createAlert = useCreateAlert();
  const [values, setValues] = useState<SheetFormValues>(() =>
    initialSheetValues(defaultSymbol, defaultPrice),
  );
  const [isQuick, setIsQuick] = useState(variant === "quick");

  const patch = (next: Partial<SheetFormValues>) => {
    setValues((prev) => ({ ...prev, ...next }));
  };

  const { numericValue, hasPrice, canArm, quickLimitReached, quickTitle } = deriveSheet(
    values,
    isQuick,
    ruleCount,
  );
  const { getPrecision } = useHyperliquidMeta();
  const pxDecimals = getPrecision(values.symbol).pxDecimals;

  const adjustPrice = (percent: number) => {
    if (!hasPrice) return;
    patch({ value: String(shiftPriceByPercent(numericValue, percent)) });
  };

  const previewRule = useMemo(
    () => (canArm ? buildSheetRule(false, values) : null),
    [values, canArm],
  );
  const previewCount = usePricePreview(previewRule, open);

  const handleSubmit = () => {
    if (!canArm || quickLimitReached) return;

    createAlert.mutate(buildSheetRule(isQuick, values), {
      onSuccess: () => {
        toast.success("Alert armed");
        setValues(initialSheetValues(defaultSymbol, defaultPrice));
        setIsQuick(variant === "quick");
        onOpenChange(false);
      },
      onError: () => {
        toast.error("Couldn't arm the alert");
      },
    });
  };

  if (isQuick) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent layout="form" className="gap-(--panel-pad)" showCloseButton={false}>
          <DialogHeader>
            <DialogTitleRow>
              <DialogTitle className="tabular-nums">{quickTitle}</DialogTitle>
              <DialogCloseButton />
            </DialogTitleRow>
          </DialogHeader>

          <DialogBody>
            <QuickAlertFields
              value={values.value}
              onValueChange={(value) => {
                patch({ value });
              }}
              pxDecimals={pxDecimals}
              operator={values.operator}
              onOperatorChange={(operator) => {
                patch({ operator });
              }}
              repeat={values.repeat}
              onRepeatChange={(repeat) => {
                patch({ repeat });
              }}
              canAdjust={hasPrice}
              onAdjust={adjustPrice}
              previewCount={previewCount}
            />
          </DialogBody>

          <QuickAlertFooter
            canArm={canArm}
            isPending={createAlert.isPending}
            limitReached={quickLimitReached}
            onArm={handleSubmit}
            onShowFull={() => {
              setIsQuick(false);
            }}
          />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent layout="form" className="gap-(--panel-pad)" showCloseButton={false}>
        <DialogHeader>
          <DialogTitleRow>
            <DialogTitle>New alert</DialogTitle>
            <DialogCloseButton />
          </DialogTitleRow>
        </DialogHeader>

        <DialogBody>
          <FullAlertForm
            values={values}
            onChange={patch}
            previewCount={previewCount}
            pxDecimals={pxDecimals}
          />
        </DialogBody>

        <FullAlertFooter canArm={canArm} isPending={createAlert.isPending} onArm={handleSubmit} />
      </DialogContent>
    </Dialog>
  );
}
