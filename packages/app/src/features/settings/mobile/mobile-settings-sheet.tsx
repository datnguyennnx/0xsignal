import { Button } from "@/components/ui/button";
import { MobileSheet } from "@/components/ui/sheet";

/* Settings sheets carry short lists, so the drag zone and header sit tighter than a content
   sheet's: the grabber reads as a handle, not as an empty band above the first title. */
const COMPACT_SHEET_CLASS =
  "[&>[data-sheet-drag-handle]]:min-h-[1.75rem] [--space-2:0.5rem] [&_[data-sheet-header]_h2]:text-(length:--sheet-title)";

interface ConfirmSheetProps {
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
}

export function ConfirmSheet({
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
}: ConfirmSheetProps) {
  return (
    <MobileSheet
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={title}
      description={message}
      detent="compact"
      sheet="settings-confirm"
      className={COMPACT_SHEET_CLASS}
    >
      <div className="flex flex-col gap-(--control-gap) pb-2">
        <Button
          type="button"
          data-slot="mobile-settings-confirm-action"
          variant="destructive"
          className="hit-area h-auto w-full py-(--space-2)"
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="hit-area h-auto w-full py-(--space-2)"
          onClick={onClose}
        >
          Cancel
        </Button>
      </div>
    </MobileSheet>
  );
}
