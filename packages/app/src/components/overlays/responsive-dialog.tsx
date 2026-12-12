import type { ReactNode } from "react";

import { ResponsiveOverlay } from "./responsive-overlay";

export interface ResponsiveDialogProps {
  readonly open: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly title?: ReactNode;
  readonly children?: ReactNode;
}

const FORM_OVERLAY = { overlayRole: "form" } as const;

/** A dialog is the `form` overlay: a medium sheet on compact/medium, a dialog when expanded. */
export function ResponsiveDialog({ open, onOpenChange, title, children }: ResponsiveDialogProps) {
  return (
    <ResponsiveOverlay
      {...FORM_OVERLAY}
      open={open}
      {...(onOpenChange === undefined ? {} : { onOpenChange })}
      title={title}
    >
      {children}
    </ResponsiveOverlay>
  );
}
