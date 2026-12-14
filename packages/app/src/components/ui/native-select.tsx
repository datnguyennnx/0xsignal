import * as React from "react";
import { ChevronDownIcon } from "lucide-react";

import { cn } from "cn";
import { useLightRef } from "@/lib/light/use-light-ref";
import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { ChoiceSheet, type ChoiceSheetOption } from "@/components/ui/choice-sheet";

function NativeSelect({
  className,
  wrapperClassName,
  bare = false,
  ...props
}: Omit<React.ComponentProps<"select">, "size"> & {
  wrapperClassName?: string;
  bare?: boolean;
}) {
  const lightRef = useLightRef();
  return (
    <div
      className={cn(
        "group/native-select hit-frame relative inline-flex w-auto min-w-fit max-w-(--select-max-w)",
        wrapperClassName,
      )}
      data-slot="native-select-wrapper"
    >
      <select
        data-slot="native-select"
        data-shape="rect"
        {...(bare ? {} : surfaceAttrs({ role: "well" }))}
        ref={lightRef}
        className={cn(
          "motion-control h-control w-full min-w-0 appearance-none px-(--control-px) pe-[calc(var(--control-px)*2+var(--icon))] type-control leading-none num tracking-(--tracking-body) text-foreground selection:bg-(--control-active-bg) selection:text-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-(--state-disabled-opacity)",
          "focus-ring",
          "invalid-ring",
          className,
        )}
        {...props}
      />
      <ChevronDownIcon
        className="pointer-events-none absolute top-1/2 right-(--control-px) size-icon -translate-y-1/2 text-muted-foreground select-none"
        aria-hidden="true"
        data-slot="native-select-icon"
      />
    </div>
  );
}

function NativeSelectOption({ className, ...props }: React.ComponentProps<"option">) {
  return (
    <option
      data-slot="native-select-option"
      className={cn("bg-[color:Canvas] text-[color:CanvasText]", className)}
      {...props}
    />
  );
}

const MOBILE_SELECT_TRIGGER_CLASS =
  "hit-area focus-ring motion-control press select-none inline-flex h-[36px] min-w-0 max-w-full shrink-0 items-center justify-center gap-1 rounded-md bg-(--option-card-bg) px-2.5 text-[length:var(--text-data)] font-semibold tabular-nums text-foreground disabled:pointer-events-none disabled:opacity-(--state-disabled-opacity)";

interface MobileSelectProps extends Omit<
  React.ComponentProps<"button">,
  "children" | "type" | "value" | "onChange" | "aria-haspopup" | "aria-expanded"
> {
  readonly label: string;
  readonly value: string;
  readonly options: readonly ChoiceSheetOption[];
  readonly onChange: (value: string) => void;
}

/**
 * The mobile counterpart of `NativeSelect`: the native popup floats unanchored near the bottom
 * edge, so a trigger opens the app's own choice sheet instead. Desktop keeps `NativeSelect`.
 */
function MobileSelect({
  label,
  value,
  options,
  onChange,
  className,
  disabled = false,
  ...props
}: MobileSelectProps) {
  const [open, setOpen] = React.useState(false);
  const optionGroupId = React.useId();
  const expanded = open && !disabled;
  if (disabled && open) setOpen(false);
  const selected = options.find((option) => option.value === value);

  return (
    <>
      <button
        type="button"
        data-slot="mobile-select"
        // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- select-like control whose popup is the app's choice sheet, not a native listbox
        role="combobox"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={expanded}
        aria-controls={expanded ? optionGroupId : undefined}
        disabled={disabled}
        onClick={() => {
          setOpen(true);
        }}
        className={cn(MOBILE_SELECT_TRIGGER_CLASS, className)}
        {...props}
      >
        <span className="min-w-0 truncate">{selected?.label ?? value}</span>
        <ChevronDownIcon
          aria-hidden="true"
          className="size-icon-sm shrink-0 text-muted-foreground"
          data-slot="mobile-select-icon"
        />
      </button>
      {expanded ? (
        <ChoiceSheet
          title={label}
          value={value}
          options={options}
          optionGroupId={optionGroupId}
          onSelect={(next) => {
            setOpen(false);
            onChange(next);
          }}
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

export { MobileSelect, NativeSelect, NativeSelectOption };
