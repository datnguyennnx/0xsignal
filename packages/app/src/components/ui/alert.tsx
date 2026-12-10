import type { ComponentProps } from "react";
import { cn } from "cn";

type AlertNoteProps = ComponentProps<"p"> & { "data-slot"?: string };

/** One inline note line; the icon column aligns with the first text line, with no box. */
function AlertNote({ className, ...props }: AlertNoteProps) {
  return (
    <p
      className={cn(
        "flex items-start gap-(--control-gap) type-body text-semantic-danger-text",
        className,
      )}
      {...props}
    />
  );
}

export { AlertNote };
