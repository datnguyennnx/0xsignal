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
  const { getPrecision } = useHyperliquidMeta();

  const tpSlModalProps = useMemo(() => {
    if (!tpSlOrder) return null;
    return {
      parentDisplay: toTpSlDisplay(tpSlOrder),
      tpDisplay: undefined,
      slDisplay: undefined,
    };
  }, [tpSlOrder]);

  const closeLimitSzDecimals = closeLimitPosition
    ? getPrecision(closeLimitPosition.coin).szDecimals
    : 4;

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

      <CancelAllDialog
        open={cancelAllOpen}
        onOpenChange={onCancelAllOpenChange}
        orderCount={orderCount}
        onConfirm={onCancelAllConfirm}
        isPending={isCancelPending}
      />

      <CloseLimitModal
        isOpen={closeLimitPosition != null}
        onClose={onCloseCloseLimit}
        position={closeLimitPosition}
        szDecimals={closeLimitSzDecimals}
        onConfirmLimitClose={onConfirmLimitClose}
        isPending={isPlacePending}
      />
    </>
  );
}
