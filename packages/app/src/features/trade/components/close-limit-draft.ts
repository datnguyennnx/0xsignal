import { useCallback, useState, type ChangeEvent } from "react";
import { formatOrderSize } from "../utils/trade-math";

export interface CloseLimitDraftPosition {
  coin: string;
  sz: number;
  isLong: boolean;
  markPx: number;
}

interface CloseLimitDraftInput {
  isOpen: boolean;
  position: CloseLimitDraftPosition | null;
  szDecimals: number;
  onConfirmLimitClose: (params: { price: string; size: string }) => void;
}

export interface CloseLimitDraft {
  price: string;
  setPrice: (value: string) => void;
  size: string;
  onSizeChange: (event: ChangeEvent<HTMLInputElement>) => void;
  sliderPercent: number;
  onSliderChange: (value: number | readonly number[]) => void;
  canConfirm: boolean;
  shouldBlockClose: () => boolean;
  confirm: () => void;
}

function hasPositiveAmount(value: string): boolean {
  return value !== "" && Number(value) > 0;
}

export function useCloseLimitDraft({
  isOpen,
  position,
  szDecimals,
  onConfirmLimitClose,
}: CloseLimitDraftInput): CloseLimitDraft {
  const [price, setPrice] = useState("");
  const [size, setSize] = useState("");
  const [sliderPercent, setSliderPercent] = useState(0);

  // A close keeps what is on screen through its exit; a reopen, or a different position, starts blank.
  const [draftSession, setDraftSession] = useState({ open: isOpen, coin: position?.coin ?? null });
  const sessionCoin = position?.coin ?? null;
  const startsFresh = isOpen && (!draftSession.open || draftSession.coin !== sessionCoin);
  if (startsFresh) {
    setDraftSession({ open: isOpen, coin: sessionCoin });
    setPrice("");
    setSize("");
    setSliderPercent(0);
  } else if (draftSession.open !== isOpen) {
    setDraftSession({ open: isOpen, coin: sessionCoin });
  }

  const onSliderChange = useCallback(
    (value: number | readonly number[]) => {
      const pct = typeof value === "number" ? value : (value[0] ?? 0);
      setSliderPercent(pct);
      if (position) {
        const rawSize = (pct / 100) * position.sz;
        setSize(formatOrderSize(rawSize, szDecimals));
      }
    },
    [position, szDecimals],
  );

  const onSizeChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value;
      setSize(value);
      if (position && Number(value) > 0) {
        const pct = Math.min(100, Math.round((Number(value) / position.sz) * 100));
        setSliderPercent(pct);
      } else {
        setSliderPercent(0);
      }
    },
    [position],
  );

  const confirm = useCallback(() => {
    onConfirmLimitClose({ price, size });
  }, [onConfirmLimitClose, price, size]);

  const shouldBlockClose = useCallback(
    (): boolean => price.trim() !== "" || size.trim() !== "",
    [price, size],
  );

  return {
    price,
    setPrice,
    size,
    onSizeChange,
    sliderPercent,
    onSliderChange,
    canConfirm: hasPositiveAmount(price) && hasPositiveAmount(size),
    shouldBlockClose,
    confirm,
  };
}
