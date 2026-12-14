import { useCallback, useEffect, useRef } from "react";

import { MobileSheet } from "@/components/ui/sheet";
import { useOrderFormController } from "../components/order-form-controller";
import { MobileQuickOrderFields } from "./order-form/quick-order-fields";

interface OrderEntrySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSide?: "buy" | "sell";
}

interface OrderDraft {
  readonly size: string;
  readonly price: string;
  readonly orderType: "market" | "limit";
  readonly showTpSl: boolean;
  readonly tpPrice: string;
  readonly slPrice: string;
}

export function OrderEntrySheet({ open, onOpenChange, initialSide }: OrderEntrySheetProps) {
  const { setSide, size, price, orderType, showTpSl, tpPrice, slPrice } = useOrderFormController();
  const draft = useRef<OrderDraft | null>(null);
  const latest = useRef<OrderDraft>({ size, price, orderType, showTpSl, tpPrice, slPrice });

  useEffect(() => {
    if (open && initialSide !== undefined) setSide(initialSide);
  }, [open, initialSide, setSide]);

  useEffect(() => {
    latest.current = { size, price, orderType, showTpSl, tpPrice, slPrice };
  }, [size, price, orderType, showTpSl, tpPrice, slPrice]);

  // The opening values are the baseline: prefill and the initial side never count as an edit.
  useEffect(() => {
    if (!open) {
      draft.current = null;
      return;
    }
    draft.current ??= latest.current;
  }, [open]);

  const shouldBlockClose = useCallback((): boolean => {
    const base = draft.current;
    if (base === null) return false;
    if (size !== base.size || price !== base.price || orderType !== base.orderType) return true;
    if (showTpSl !== base.showTpSl) return true;
    return showTpSl && (tpPrice !== base.tpPrice || slPrice !== base.slPrice);
  }, [size, price, orderType, showTpSl, tpPrice, slPrice]);

  // Mobile entry is always a bottom sheet; unmounting on close keeps the shared controller state.
  if (!open) return null;

  return (
    <MobileSheet
      open
      onOpenChange={onOpenChange}
      title="Order Entry"
      detent="full"
      shouldBlockClose={shouldBlockClose}
    >
      <MobileQuickOrderFields />
    </MobileSheet>
  );
}
