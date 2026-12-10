import * as React from "react";
import { CheckIcon } from "lucide-react";
import { cn } from "cn";

import { Surface } from "@/components/surface/surface";

function Checkbox({
  checked,
  onCheckedChange,
  className,
  children,
  disabled,
  "aria-invalid": ariaInvalid,
  ...props
}: Omit<React.ComponentProps<"input">, "type" | "size" | "checked" | "onChange"> & {
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        "relative inline-flex cursor-pointer items-center gap-inline type-control select-none has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-(--state-disabled-opacity)",
        className,
      )}
    >
      <input
        type="checkbox"
        className="sr-only peer"
        checked={checked}
        disabled={disabled}
        aria-invalid={ariaInvalid}
        onChange={(event) => onCheckedChange?.(event.target.checked)}
        {...props}
      />
      <Surface
        as="span"
        surfaceRole="control"
        radius="chip"
        aria-hidden="true"
        data-state={checked ? "checked" : "unchecked"}
        data-active={checked || undefined}
        className="motion-control focus-peer inline-flex size-icon shrink-0 items-center justify-center"
      >
        {checked && <CheckIcon className="size-icon-sm" />}
      </Surface>
      {children}
    </label>
  );
}

export { Checkbox };
