import * as React from "react";

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFormFactor } from "@/lib/form-factor";

import { ActionSheet, type ActionSheetAction } from "./action-sheet";
import { MobileSheet } from "@/components/ui/sheet";
import { resolveOverlayPresentation } from "./overlay-policy";
import type { OverlayRole } from "./overlay-types";

export interface ResponsiveOverlayProps {
  readonly overlayRole: OverlayRole;
  readonly open: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly title?: React.ReactNode;
  readonly description?: React.ReactNode;
  readonly children?: React.ReactNode;
}

const NO_ACTIONS: readonly ActionSheetAction[] = [];

/** Embedded webviews can report a breakpoint crossing as a plain resize; re-read the factor there too. */
function useViewportRefresh(): void {
  const [, setTick] = React.useState(0);

  React.useEffect(() => {
    const refresh = (): void => {
      setTick((tick) => tick + 1);
    };
    window.addEventListener("resize", refresh);
    return () => {
      window.removeEventListener("resize", refresh);
    };
  }, []);
}

export function ResponsiveOverlay({
  overlayRole,
  open,
  onOpenChange,
  title,
  description,
  children,
}: ResponsiveOverlayProps) {
  const formFactor = useFormFactor();
  useViewportRefresh();
  const presentation = resolveOverlayPresentation(overlayRole, formFactor);
  const changeProps = onOpenChange === undefined ? {} : { onOpenChange };

  if (presentation === "sheet" || presentation === "full-sheet") {
    return (
      <MobileSheet
        open={open}
        {...changeProps}
        title={title}
        description={description}
        detent={presentation === "sheet" ? "medium" : "full"}
      >
        {children}
      </MobileSheet>
    );
  }

  if (presentation === "action-sheet") {
    return (
      <ActionSheet
        open={open}
        {...changeProps}
        title={title}
        description={description}
        actions={NO_ACTIONS}
      >
        {children}
      </ActionSheet>
    );
  }

  if (presentation === "dialog") {
    return (
      <Dialog open={open} {...changeProps}>
        <DialogContent layout="dialog" aria-modal="true" data-presentation="dialog">
          {title !== undefined && (
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              {description !== undefined && <DialogDescription>{description}</DialogDescription>}
            </DialogHeader>
          )}
          <DialogBody>{children}</DialogBody>
        </DialogContent>
      </Dialog>
    );
  }

  // Popover, route, native-select, inline and alert-dialog presentations own their own surfaces.
  return null;
}
