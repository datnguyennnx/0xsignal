import * as React from "react";

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  EXPANDED_MIN_WIDTH_REM,
  MEDIUM_MIN_WIDTH_REM,
  PX_PER_REM,
  formFactorForWidth,
  type FormFactor,
} from "@/lib/form-factor/form-factor";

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

const EXPANDED_QUERY = `(min-width: ${EXPANDED_MIN_WIDTH_REM}rem)`;
const MEDIUM_QUERY = `(min-width: ${MEDIUM_MIN_WIDTH_REM}rem)`;

interface MediaQueries {
  readonly source: typeof window.matchMedia;
  readonly medium: MediaQueryList;
  readonly expanded: MediaQueryList;
}

const viewportSubscribers = new Set<() => void>();
let mediaQueries: MediaQueries | null = null;
let mediaWidth: number | null = null;
let attachedQueries: MediaQueries | null = null;
let cachedFactor: FormFactor | null = null;

function detachQueries(): void {
  if (attachedQueries === null) return;
  attachedQueries.medium.removeEventListener("change", refreshViewport);
  attachedQueries.expanded.removeEventListener("change", refreshViewport);
  attachedQueries = null;
}

function attachQueries(queries: MediaQueries | null): void {
  if (attachedQueries === queries) return;
  detachQueries();
  attachedQueries = queries;
  if (queries === null) return;
  queries.medium.addEventListener("change", refreshViewport);
  queries.expanded.addEventListener("change", refreshViewport);
}

/* Rebuilt on width change: embedded webviews can report a breakpoint crossing as a plain resize. */
function queriesForViewport(): MediaQueries | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  const source = window.matchMedia;
  const width = window.innerWidth;
  if (mediaQueries !== null && mediaWidth === width && mediaQueries.source === source) {
    return mediaQueries;
  }
  mediaWidth = width;
  mediaQueries = {
    source,
    medium: source.call(window, MEDIUM_QUERY),
    expanded: source.call(window, EXPANDED_QUERY),
  };
  if (viewportSubscribers.size > 0) attachQueries(mediaQueries);
  return mediaQueries;
}

function readFactor(): FormFactor {
  if (typeof window === "undefined") return "compact";
  const queries = queriesForViewport();
  if (queries === null) return formFactorForWidth(window.innerWidth / PX_PER_REM);
  if (queries.expanded.matches) return "expanded";
  if (queries.medium.matches) return "medium";
  return "compact";
}

function refreshViewport(): void {
  const next = readFactor();
  if (next === cachedFactor) return;
  cachedFactor = next;
  for (const notify of viewportSubscribers) notify();
}

function subscribeViewport(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  viewportSubscribers.add(onStoreChange);
  if (viewportSubscribers.size === 1) {
    cachedFactor = readFactor();
    attachQueries(queriesForViewport());
    window.addEventListener("resize", refreshViewport);
  }
  return () => {
    viewportSubscribers.delete(onStoreChange);
    if (viewportSubscribers.size > 0) return;
    window.removeEventListener("resize", refreshViewport);
    detachQueries();
    cachedFactor = null;
  };
}

function subscribeNothing(): () => void {
  return () => {};
}

function getFormFactorSnapshot(): FormFactor {
  if (viewportSubscribers.size > 0 && cachedFactor !== null) return cachedFactor;
  const next = readFactor();
  cachedFactor = next;
  return next;
}

function getClosedFormFactorSnapshot(): FormFactor {
  return cachedFactor ?? "compact";
}

function getServerFormFactorSnapshot(): FormFactor {
  return "compact";
}

function useSharedFormFactor(open: boolean): FormFactor {
  return React.useSyncExternalStore(
    open ? subscribeViewport : subscribeNothing,
    open ? getFormFactorSnapshot : getClosedFormFactorSnapshot,
    getServerFormFactorSnapshot,
  );
}

export function ResponsiveOverlay({
  overlayRole,
  open,
  onOpenChange,
  title,
  description,
  children,
}: ResponsiveOverlayProps) {
  const formFactor = useSharedFormFactor(open);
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
