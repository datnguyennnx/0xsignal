import { useMemo, useState } from "react";
import { toast } from "sonner";

import { resolveOverlayPresentation } from "@/components/overlays/overlay-policy";
import { useHyperliquidMeta } from "@/features/trade/hooks/use-hyperliquid-meta";
import { useFormFactor } from "@/lib/form-factor";

import { useCreateAlert } from "../hooks/use-alert-mutations";
import { deriveSheet, initialSheetValues } from "../lib/alert-sheet-model";
import { usePricePreview } from "../lib/preview";
import { buildSheetRule, shiftPriceByPercent, type SheetFormValues } from "../lib/rule-build";

import { AlertDialogSheet } from "./alert-sheet-dialog";
import { AlertMobileSheet } from "./alert-sheet-mobile";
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

  const { symbol, operator, value, repeat, expiry, forSeconds } = values;
  const previewRule = useMemo(
    () =>
      canArm
        ? buildSheetRule(isQuick, { symbol, operator, value, repeat, expiry, forSeconds })
        : null,
    [canArm, isQuick, symbol, operator, value, repeat, expiry, forSeconds],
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

  const formFactor = useFormFactor();
  const isMobile = resolveOverlayPresentation("form", formFactor) === "sheet";

  const fields = isQuick ? (
    <QuickAlertFields
      value={values.value}
      onValueChange={(nextValue) => {
        patch({ value: nextValue });
      }}
      pxDecimals={pxDecimals}
      operator={values.operator}
      onOperatorChange={(nextOperator) => {
        patch({ operator: nextOperator });
      }}
      repeat={values.repeat}
      onRepeatChange={(nextRepeat) => {
        patch({ repeat: nextRepeat });
      }}
      canAdjust={hasPrice}
      onAdjust={adjustPrice}
      previewCount={previewCount}
    />
  ) : (
    <FullAlertForm
      values={values}
      onChange={patch}
      previewCount={previewCount}
      pxDecimals={pxDecimals}
    />
  );

  const footer = isQuick ? (
    <QuickAlertFooter
      canArm={canArm}
      isPending={createAlert.isPending}
      limitReached={quickLimitReached}
      onArm={handleSubmit}
      onShowFull={() => {
        setIsQuick(false);
      }}
    />
  ) : (
    <FullAlertFooter canArm={canArm} isPending={createAlert.isPending} onArm={handleSubmit} />
  );

  if (isMobile) {
    return (
      <AlertMobileSheet
        open={open}
        onOpenChange={onOpenChange}
        title={isQuick ? quickTitle : "New alert"}
        detent={isQuick ? "medium" : "full"}
        isQuick={isQuick}
        fields={fields}
        canArm={canArm}
        isPending={createAlert.isPending}
        quickLimitReached={quickLimitReached}
        onShowFull={() => {
          setIsQuick(false);
        }}
        onSubmit={handleSubmit}
      />
    );
  }

  return (
    <AlertDialogSheet
      open={open}
      onOpenChange={onOpenChange}
      title={isQuick ? quickTitle : "New alert"}
      fields={fields}
      footer={footer}
    />
  );
}
