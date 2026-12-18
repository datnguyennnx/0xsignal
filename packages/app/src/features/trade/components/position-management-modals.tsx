import { useMemo } from "react";
import type { OpenOrder } from "@0xsignal/shared";
import { TpSlViewModal } from "./tp-sl-view-modal";
import { CancelAllDialog } from "./cancel-all-dialog";
import { CloseLimitModal } from "./close-limit-modal";
import { toTpSlDisplay } from "../utils/tp-sl-view-utils";
import { useHyperliquidMeta } from "../hooks/use-hyperliquid-meta";

export type TpSlOrder = OpenOrder;

interface CloseLimitPosition {
  coin: string;
  sz: number;
  isLong: boolean;
  markPx: number;
}

interface PositionManagementModalsProps {
  tpSlOrder: OpenOrder | null;
  onCloseTpSl: () => void;
  cancelAllOpen: boolean;
  onCancelAllOpenChange: (open: boolean) => void;
  orderCount: number;
  onCancelAllConfirm: () => void;
  isCancelPending: boolean;
  closeLimitPosition: CloseLimitPosition | null;
  onCloseCloseLimit: () => void;
  onConfirmLimitClose: (values: { price: string; size: string }) => void;
  isPlacePending: boolean;
}

interface CloseLimitModalHostProps {
  position: CloseLimitPosition;
  onClose: () => void;
  onConfirmLimitClose: (values: { price: string; size: string }) => void;
  isPending: boolean;
}

function CloseLimitModalHost({
  position,
  onClose,
  onConfirmLimitClose,
  isPending,
}: CloseLimitModalHostProps) {
  const { getPrecision } = useHyperliquidMeta();

  return (
    <CloseLimitModal
      isOpen
      onClose={onClose}
      position={position}
      szDecimals={getPrecision(position.coin).szDecimals}
      onConfirmLimitClose={onConfirmLimitClose}
      isPending={isPending}
    />
  );
}

export function PositionManagementModals({
  tpSlOrder,
  onCloseTpSl,
  cancelAllOpen,
  onCancelAllOpenChange,
  orderCount,
  onCancelAllConfirm,
  isCancelPending,
  closeLimitPosition,
  onCloseCloseLimit,
  onConfirmLimitClose,
  isPlacePending,
}: PositionManagementModalsProps) {
  const tpSlModalProps = useMemo(() => {
    if (!tpSlOrder) return null;
    return {
      parentDisplay: toTpSlDisplay(tpSlOrder),
      tpDisplay: undefined,
      slDisplay: undefined,
    };
  }, [tpSlOrder]);

  return (
    <>
      {tpSlModalProps && (
        <TpSlViewModal
          open={tpSlOrder != null}
          onOpenChange={(open) => {
            if (!open) onCloseTpSl();
          }}
          parentOrder={tpSlModalProps.parentDisplay}
          tpOrder={tpSlModalProps.tpDisplay}
          slOrder={tpSlModalProps.slDisplay}
        />
      )}

      {cancelAllOpen && (
        <CancelAllDialog
          open
          onOpenChange={onCancelAllOpenChange}
          orderCount={orderCount}
          onConfirm={onCancelAllConfirm}
          isPending={isCancelPending}
        />
      )}

      {closeLimitPosition !== null && (
        <CloseLimitModalHost
          position={closeLimitPosition}
          onClose={onCloseCloseLimit}
          onConfirmLimitClose={onConfirmLimitClose}
          isPending={isPlacePending}
        />
      )}
    </>
  );
}
