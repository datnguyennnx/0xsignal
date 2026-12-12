import { Fragment, useId } from "react";
import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { MobileSheet } from "@/components/ui/sheet";
import type { SettingsChoiceItem } from "@/features/settings/settings-schema";

const PICKER_SHEET_CLASS = "max-h-[min(78dvh,30rem)] [--panel-pad:1rem] [--space-3:0.5rem]";
const OPTION_CLASS =
  "focus-ring flex min-h-[3.25rem] w-full items-center gap-3 text-left text-[0.9375rem] text-foreground hover:bg-(--menu-pressed-fill) active:bg-(--menu-pressed-fill)";

interface ChoiceSheetProps {
  readonly item: SettingsChoiceItem;
  readonly value: string;
  readonly onSelect: (value: string) => void;
  readonly onClose: () => void;
}

export function ChoiceSheet({ item, value, onSelect, onClose }: ChoiceSheetProps) {
  const name = useId();
  return (
    <MobileSheet
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={item.label}
      detent="compact"
      sheet="settings-picker"
      className={PICKER_SHEET_CLASS}
    >
      <div role="radiogroup" aria-label={item.label} className="flex flex-col">
        {item.options.map((option, index) => {
          const checked = option.value === value;
          return (
            <Fragment key={option.value}>
              {index > 0 ? (
                <span
                  aria-hidden="true"
                  data-slot="mobile-settings-option-separator"
                  className="h-px bg-border/60"
                />
              ) : null}
              <label key={option.value} className={OPTION_CLASS}>
                <input
                  type="radio"
                  name={name}
                  value={option.value}
                  checked={checked}
                  onChange={() => {
                    onSelect(option.value);
                  }}
                  className="sr-only"
                />
                <span className="min-w-0 truncate">{option.label}</span>
                {checked ? <Check aria-hidden="true" className="ml-auto size-4 shrink-0" /> : null}
              </label>
            </Fragment>
          );
        })}
      </div>
    </MobileSheet>
  );
}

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
    >
      <div className="flex flex-col gap-(--control-gap) pb-2">
        <Button
          type="button"
          data-slot="mobile-settings-confirm-action"
          variant="destructive"
          className="hit-area h-(--action-h)! w-full"
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="hit-area h-(--action-h)! w-full"
          onClick={onClose}
        >
          Cancel
        </Button>
      </div>
    </MobileSheet>
  );
}
