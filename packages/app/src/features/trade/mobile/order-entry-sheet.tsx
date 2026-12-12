import { useEffect } from "react";

import { MobileSheet } from "@/components/ui/sheet";
import { useOrderFormController } from "../components/order-form-controller";
import { MobileQuickOrderFields } from "./order-form/quick-order-fields";

interface OrderEntrySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSide?: "buy" | "sell";
}

export function OrderEntrySheet({ open, onOpenChange, initialSide }: OrderEntrySheetProps) {
  const { setSide } = useOrderFormController();

  useEffect(() => {
    if (open && initialSide !== undefined) setSide(initialSide);
  }, [open, initialSide, setSide]);

  // Mobile entry is always a bottom sheet; unmounting on close keeps the shared controller state.
  if (!open) return null;

  return (
    <MobileSheet open onOpenChange={onOpenChange} title="Order Entry" detent="full">
      <MobileQuickOrderFields />
    </MobileSheet>
  );
}
