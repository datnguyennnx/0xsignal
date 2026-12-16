import * as React from "react";
import { ChevronDownIcon } from "lucide-react";

import { cn } from "cn";
import { useLightRef } from "@/lib/light/use-light-ref";
import { surfaceAttrs } from "@/components/surface/surface-attrs";
import type { ChoiceSheetOption } from "@/components/ui/choice-sheet";
import { Picker } from "@/components/ui/picker";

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

interface MobileSelectProps extends Omit<
  React.ComponentProps<"button">,
  | "children"
  | "type"
  | "value"
  | "onChange"
  | "role"
  | "aria-haspopup"
  | "aria-expanded"
  | "aria-controls"
> {
  readonly label: string;
  readonly value: string;
  readonly options: readonly ChoiceSheetOption[];
  readonly onChange: (value: string) => void;
}

function MobileSelect({ label, value, options, onChange, ...props }: MobileSelectProps) {
  return (
    <Picker
      label={label}
      value={value}
      options={options}
      onChange={onChange}
      presentation="choice"
      {...props}
    />
  );
}

export { MobileSelect, NativeSelect, NativeSelectOption };
