import { Fragment, useId } from "react";
import { Check } from "lucide-react";

import { cn } from "cn";
import { MobileSheet } from "@/components/ui/sheet";

/* A compact picker is sized to its options, so the drag handle is not a resize affordance:
   the sheet dismisses through Escape, back and the scrim, and never advertises a grab. */
const SHEET_CLASS =
  "max-h-[min(64dvh,24rem)] [--panel-pad:1rem] [--space-3:0.5rem] [&>[data-sheet-drag-handle]]:hidden [&_[data-sheet-header]_h2]:text-(length:--sheet-title)";
const OPTION_CLASS =
  "relative flex min-h-[3.25rem] w-full cursor-pointer items-center justify-between gap-3 rounded-(--r-inner) px-3 text-left text-[1.0625rem] leading-[1.375rem] text-foreground select-none transition-colors duration-150 ease-out hover:bg-(--state-hover-fill) active:bg-(--menu-pressed-fill) motion-reduce:transition-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-0 has-[:focus-visible]:outline-(--focus-color)";
const OPTION_SELECTED_CLASS = "bg-(--selected-fill) font-semibold hover:bg-(--selected-fill)";
const OPTION_SEPARATOR_CLASS = "ms-3 h-px bg-border/40";

export interface ChoiceSheetOption {
  readonly value: string;
  readonly label: string;
}

interface ChoiceSheetProps {
  readonly title: string;
  readonly value: string;
  readonly options: readonly ChoiceSheetOption[];
  readonly onSelect: (value: string) => void;
  readonly onClose: () => void;
  readonly optionGroupId?: string;
}

export function ChoiceSheet({
  title,
  value,
  options,
  onSelect,
  onClose,
  optionGroupId,
}: ChoiceSheetProps) {
  const name = useId();
  return (
    <MobileSheet
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={title}
      detent="compact"
      sheet="settings-picker"
      className={SHEET_CLASS}
    >
      <div id={optionGroupId} role="radiogroup" aria-label={title} className="flex flex-col">
        {options.map((option, index) => {
          const checked = option.value === value;
          return (
            <Fragment key={option.value}>
              {index > 0 ? (
                <span
                  aria-hidden="true"
                  data-slot="choice-sheet-option-separator"
                  className={OPTION_SEPARATOR_CLASS}
                />
              ) : null}
              <label
                data-slot="choice-sheet-option"
                data-selected={checked ? "true" : undefined}
                className={cn(OPTION_CLASS, checked && OPTION_SELECTED_CLASS)}
              >
                <input
                  type="radio"
                  name={name}
                  value={option.value}
                  checked={checked}
                  onChange={() => {
                    onSelect(option.value);
                    onClose();
                  }}
                  className="sr-only"
                />
                <span className="min-w-0 truncate">{option.label}</span>
                {checked ? (
                  <Check
                    aria-hidden="true"
                    data-slot="choice-sheet-check"
                    className="size-4 shrink-0 text-(--accent-ink)"
                  />
                ) : null}
              </label>
            </Fragment>
          );
        })}
      </div>
    </MobileSheet>
  );
}
