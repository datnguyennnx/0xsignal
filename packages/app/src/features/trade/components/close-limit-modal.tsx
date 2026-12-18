import { useCallback, type ReactNode } from "react";
import { MobileSheet } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { useFormFactor } from "@/lib/form-factor";
import { useCloseLimitDraft, type CloseLimitDraftPosition } from "./close-limit-draft";

const SHELL_TITLE = "Limit Close";
const SHELL_DESCRIPTION = "This will send an order to close your position at the limit price.";

interface CloseLimitModalProps {
  isOpen: boolean;
  onClose: () => void;
  position: CloseLimitDraftPosition | null;
  szDecimals: number;
  onConfirmLimitClose: (params: { price: string; size: string }) => void;
  isPending: boolean;
}

interface CloseLimitShellProps {
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  shouldBlockClose: () => boolean;
  footer: ReactNode;
  children: ReactNode;
}

/* The sheet and the dialog differ only in presentation; the copy, body and footer stay shared. */
function CloseLimitShell({
  onOpenChange,
  title,
  description,
  shouldBlockClose,
  footer,
  children,
}: CloseLimitShellProps) {
  const expanded = useFormFactor() === "expanded";

  if (!expanded) {
    return (
      <MobileSheet
        open
        onOpenChange={onOpenChange}
        title={title}
        description={description}
        detent="medium"
        sheet="close-limit"
        footer={footer}
        shouldBlockClose={shouldBlockClose}
      >
        <div className="flex flex-col gap-stack pb-2">{children}</div>
      </MobileSheet>
    );
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent layout="dialog" className="gap-stack">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {children}

        {footer}
      </DialogContent>
    </Dialog>
  );
}

interface CloseLimitModalContentProps {
  onClose: () => void;
  position: CloseLimitDraftPosition | null;
  szDecimals: number;
  onConfirmLimitClose: (params: { price: string; size: string }) => void;
  isPending: boolean;
}

function CloseLimitModalContent({
  onClose,
  position,
  szDecimals,
  onConfirmLimitClose,
  isPending,
}: CloseLimitModalContentProps) {
  const {
    price,
    setPrice,
    size,
    onSizeChange,
    sliderPercent,
    onSliderChange,
    canConfirm,
    shouldBlockClose,
    confirm,
  } = useCloseLimitDraft({ position, szDecimals, onConfirmLimitClose });

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) onClose();
    },
    [onClose],
  );

  const form = (
    <div className="space-y-3">
      <div className="space-y-3">
        <Label className="type-label uppercase tracking-(--tracking-label) text-muted-foreground font-normal">
          Price (USDC)
        </Label>
        <div className="relative">
          <Input
            type="number"
            value={price}
            onChange={(e) => {
              setPrice(e.target.value);
            }}
            placeholder="0.00"
            className="tabular-nums"
          />
          <Button
            type="button"
            variant="link"
            size="auto"
            onClick={() => {
              if (position !== null) setPrice(position.markPx.toFixed(2));
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-foreground hover:text-foreground/80 hover:no-underline"
          >
            Mid
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        <Label className="type-label uppercase tracking-(--tracking-label) text-muted-foreground font-normal">
          Size {position ? `(${position.coin})` : ""}
        </Label>
        <Input
          type="number"
          value={size}
          onChange={onSizeChange}
          placeholder="0.00"
          className="tabular-nums"
        />
      </div>

      <Slider
        value={[sliderPercent]}
        onValueChange={onSliderChange}
        min={0}
        max={100}
        step={1}
        className="**:data-[slot=slider-track]:hover:bg-muted/40 **:data-[slot=slider-range]:hover:brightness-110"
      />

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="type-label text-muted-foreground">Closing</span>
          <span className="type-data tabular-nums text-foreground">
            {size && Number(size) > 0 ? `${size} ${position?.coin ?? ""}` : "—"}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="type-label text-muted-foreground">Direction</span>
          <span className="type-data tabular-nums">
            {position ? (position.isLong ? "Close Long" : "Close Short") : "—"}
          </span>
        </div>
      </div>
    </div>
  );

  const submit = (
    <Button
      variant="cta"
      onClick={confirm}
      disabled={!canConfirm || isPending}
      className="hit-area w-full"
    >
      {isPending ? "Closing..." : "Close position"}
    </Button>
  );

  return (
    <CloseLimitShell
      onOpenChange={handleOpenChange}
      title={SHELL_TITLE}
      description={SHELL_DESCRIPTION}
      shouldBlockClose={shouldBlockClose}
      footer={submit}
    >
      {form}
    </CloseLimitShell>
  );
}

export function CloseLimitModal({
  isOpen,
  onClose,
  position,
  szDecimals,
  onConfirmLimitClose,
  isPending,
}: CloseLimitModalProps) {
  if (!isOpen) return null;

  // A reopen or a different coin starts blank; the key remounts the draft for the new open session.
  return (
    <CloseLimitModalContent
      key={position?.coin ?? ""}
      onClose={onClose}
      position={position}
      szDecimals={szDecimals}
      onConfirmLimitClose={onConfirmLimitClose}
      isPending={isPending}
    />
  );
}
