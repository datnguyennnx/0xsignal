import * as React from "react";
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog";
import { cn } from "cn";

import {
  confirmSheetDiscard,
  FOCUSABLE_SELECTOR,
  isOverlayOpen,
  isTopSheetLayer,
  registerSheetLayer,
  useKeyboardInset,
  usePrefersReducedMotion,
  useScrollLock,
  useSheetDismissal,
  useSheetFocusReturn,
  type SheetFocusReturn,
  type SheetId,
} from "@/components/overlays/sheet-contract";
import {
  SheetHeader as MobileSheetHeader,
  SheetHeaderProvider,
  type SheetHeaderContextValue,
} from "@/components/overlays/sheet-header";
import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { useLightRef } from "@/lib/light/use-light-ref";
import { dragVelocity, nearestDetent, projectMomentum, type DragSample } from "@/lib/motion/drag";
import { createOverlayMotion, type OverlayMotion } from "@/lib/motion/overlay-motion";

import { overlayHost, overlayZ } from "./overlay-layer";

type SheetSide = "top" | "right" | "bottom" | "left";

type SheetDetent = "compact" | "medium" | "large" | "full";

const OVERLAY_SURFACE = surfaceAttrs({ role: "overlay", solid: true });

/* A sheet's nesting level, so a sheet rendered inside another one sits on top of it. */
const SheetLayerDepthContext = React.createContext(0);

const SHEET_SIDE_CLASS: Record<SheetSide, string> = {
  top: "inset-x-0 top-0 max-h-[85dvh] rounded-b-[var(--radius-overlay)] motion-safe:data-open:slide-in-from-top-2",
  right:
    "inset-y-0 right-0 h-full w-3/4 max-w-sm rounded-l-[var(--radius-overlay)] motion-safe:data-open:slide-in-from-right-2",
  bottom:
    "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-[var(--radius-overlay)] pb-[env(safe-area-inset-bottom)] motion-safe:data-open:slide-in-from-bottom-2",
  left: "inset-y-0 left-0 h-full w-3/4 max-w-sm rounded-r-[var(--radius-overlay)] motion-safe:data-open:slide-in-from-left-2",
};

const SHEET_MOTION_CLASS =
  "motion-safe:data-open:animate-in motion-safe:data-open:fade-in-0 data-reduced-motion:data-open:animate-in data-reduced-motion:data-open:fade-in-0";

const BACKDROP_CLASS = "scrim fixed inset-0";
type OverlayStyle = SheetPrimitive.Backdrop.Props["style"];

function stackStyle(style: OverlayStyle, zIndex: string): OverlayStyle {
  if (typeof style === "function") {
    return (state) => ({ zIndex, ...style(state) });
  }
  return { zIndex, ...style };
}
const DETENT_HEIGHT: Record<SheetDetent, string> = {
  compact: "max-h-[40dvh]",
  medium: "max-h-[70dvh]",
  large: "max-h-[80dvh]",
  full: "h-auto max-h-[80dvh]",
};

const MOBILE_SHEET_CLASS =
  "fixed inset-x-0 bottom-0 flex h-auto flex-col overflow-hidden rounded-t-[var(--radius-overlay)] pb-[env(safe-area-inset-bottom)] type-body text-popover-foreground outline-none motion-safe:fade-in-0";
const DRAG_HANDLE_CLASS = "flex min-h-11 shrink-0 touch-none items-center justify-center";
const DRAG_GRIP_CLASS = "h-1 w-10 rounded-full bg-foreground/20";
const SCROLL_CLASS =
  "min-h-0 flex-1 overflow-y-auto overscroll-contain px-(--panel-pad) pb-(--space-3)";
const STICKY_HEADER_CLASS = "sticky top-0 z-10 touch-none";
const FOOTER_CLASS = "shrink-0 border-t border-border/40 p-(--panel-pad)";

const DRAG_SLOP = 10;
const DRAG_DISMISS_FRACTION = 0.25;
const DRAG_DISMISS_MIN = 72;
const DRAG_RUBBER_BAND = 160;
const DRAG_INTERACTIVE_SELECTOR =
  'button, a[href], input, select, textarea, [role="button"], [contenteditable="true"]';
interface SheetDrag {
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  readonly grabOffset: number;
  readonly restingTop: number;
  readonly height: number;
  readonly origin: number;
  readonly motion: OverlayMotion;
  readonly samples: DragSample[];
  dragging: boolean;
}

function dragZone(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest("[data-sheet-drag-handle]") !== null) return true;
  if (target.closest("[data-sheet-header]") === null) return false;
  return target.closest(DRAG_INTERACTIVE_SELECTOR) === null;
}

/* The popup rests at its settled transform, so the grab origin is the controller's own value. */
function grabOrigin(motion: OverlayMotion): number {
  const origin = motion.current();
  motion.grab(origin);
  return origin;
}

function rubberBand(distance: number): number {
  return (distance * DRAG_RUBBER_BAND) / (DRAG_RUBBER_BAND + distance);
}

function dragTravel(raw: number, dismissAt: number): number {
  if (raw <= 0) return 0;
  if (raw <= dismissAt) return raw;
  return dismissAt + rubberBand(raw - dismissAt);
}

function dismissDistance(height: number): number {
  return Math.max(DRAG_DISMISS_MIN, height * DRAG_DISMISS_FRACTION);
}

function releasePointer(node: HTMLElement, pointerId: number): void {
  if (node.hasPointerCapture(pointerId)) node.releasePointerCapture(pointerId);
}

function Sheet({ ...props }: SheetPrimitive.Root.Props) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

function SheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose({ ...props }: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

interface SheetOpenEffectProps {
  readonly popupRef: React.RefObject<HTMLDivElement | null>;
  readonly depth: number;
  readonly requestClose: () => boolean;
  readonly focusReturn: SheetFocusReturn;
}

/* The portal mounts after the runtime commit, so registration waits for this child's effect. */
function SheetOpenEffect({ popupRef, depth, requestClose, focusReturn }: SheetOpenEffectProps) {
  React.useEffect(() => {
    const node = popupRef.current;
    if (node === null) return () => {};
    const releaseLayer = registerSheetLayer(node, depth, requestClose);
    if (isTopSheetLayer(node)) {
      focusReturn.capture();
      /* Body controls lead focus; the popup itself is only the fallback. */
      const target =
        node.querySelector<HTMLElement>(
          `[data-sheet-body] ${FOCUSABLE_SELECTOR}, [data-sheet-footer] ${FOCUSABLE_SELECTOR}`,
        ) ?? node;
      target.focus();
    }
    return () => {
      releaseLayer();
      focusReturn.release();
    };
  }, [depth, focusReturn, popupRef, requestClose]);
  return null;
}

function SheetPortal({ container, ...props }: SheetPrimitive.Portal.Props) {
  return (
    <SheetPrimitive.Portal
      data-slot="sheet-portal"
      container={container ?? (typeof document === "undefined" ? undefined : overlayHost())}
      {...props}
    />
  );
}

function SheetOverlay({ className, style, ...props }: SheetPrimitive.Backdrop.Props) {
  return (
    <SheetPrimitive.Backdrop
      data-slot="sheet-overlay"
      data-overlay-backdrop=""
      className={cn(BACKDROP_CLASS, className)}
      style={stackStyle(style, overlayZ("scrim"))}
      {...props}
    />
  );
}

function SheetContent({
  className,
  children,
  side = "right",
  ...props
}: SheetPrimitive.Popup.Props & {
  side?: SheetSide;
}) {
  const lightRef = useLightRef();

  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        data-side={side}
        ref={lightRef}
        {...OVERLAY_SURFACE}
        className={cn(
          "fixed z-50 flex flex-col overflow-y-auto overscroll-contain type-body text-popover-foreground outline-none",
          SHEET_SIDE_CLASS[side],
          SHEET_MOTION_CLASS,
          className,
        )}
        style={{ zIndex: overlayZ("modal") }}
        {...props}
      >
        {children}
      </SheetPrimitive.Popup>
    </SheetPortal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex shrink-0 flex-col gap-(--space-1) p-(--panel-pad)", className)}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn(
        "mt-auto flex shrink-0 flex-col gap-(--control-gap) p-(--panel-pad)",
        className,
      )}
      {...props}
    />
  );
}

function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("type-title font-semibold", className)}
      {...props}
    />
  );
}

function SheetDescription({ className, ...props }: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("type-body text-muted-foreground", className)}
      {...props}
    />
  );
}

type SheetOpenChange = NonNullable<SheetPrimitive.Root.Props["onOpenChange"]>;

export interface MobileSheetProps {
  readonly open: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly title?: React.ReactNode;
  readonly ariaLabel?: string;
  readonly description?: React.ReactNode;
  readonly detent?: SheetDetent;
  readonly dismissible?: boolean;
  readonly children?: React.ReactNode;
  readonly footer?: React.ReactNode;
  readonly className?: string;
  readonly sheet?: SheetId;
  readonly headerAction?: React.ReactNode;
  /** Optional in-header back step; sheets that never drill down leave it out. */
  readonly onBack?: () => void;
  readonly backLabel?: string;
  readonly titleClassName?: string;
  /** Dirty-form gate: a dismiss gesture asks for confirmation instead of discarding input. */
  readonly shouldBlockClose?: () => boolean;
}

function MobileSheet({ open, ...props }: MobileSheetProps) {
  if (!open) return null;
  return <MobileSheetRuntime {...props} />;
}

function MobileSheetRuntime({
  onOpenChange,
  title,
  ariaLabel,
  description,
  detent = "large",
  dismissible = true,
  children,
  footer,
  className,
  sheet,
  headerAction,
  onBack,
  backLabel,
  titleClassName,
  shouldBlockClose,
}: Omit<MobileSheetProps, "open">) {
  const titleId = React.useId();
  const descriptionId = React.useId();
  const depth = React.useContext(SheetLayerDepthContext);
  const reducedMotion = usePrefersReducedMotion();
  const keyboardInset = useKeyboardInset();
  const popupRef = React.useRef<HTMLDivElement | null>(null);
  const dragRef = React.useRef<SheetDrag | null>(null);
  const motionRef = React.useRef<OverlayMotion | null>(null);
  const reducedPreference = React.useRef(reducedMotion);
  const guardRef = React.useRef(shouldBlockClose);
  const focusReturn = useSheetFocusReturn();
  const lightRef = useLightRef();

  React.useEffect(() => {
    guardRef.current = shouldBlockClose;
  }, [shouldBlockClose]);

  /*
   * One controller per popup, built with the preference in force when the drag starts.
   * Rebuilding it on a preference flip would discard an exit already in flight.
   */
  const motionFor = React.useCallback((node: HTMLElement): OverlayMotion => {
    motionRef.current ??= createOverlayMotion(node, { reduced: reducedPreference.current });
    return motionRef.current;
  }, []);

  React.useEffect(() => {
    reducedPreference.current = reducedMotion;
  }, [reducedMotion]);

  const onOpenChangeRef = React.useRef(onOpenChange);
  React.useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  const requestClose = React.useCallback((): boolean => {
    if (guardRef.current?.() === true && !confirmSheetDiscard()) return false;
    onOpenChangeRef.current?.(false);
    return true;
  }, []);

  const dismiss = React.useCallback((): void => {
    requestClose();
  }, [requestClose]);

  const attachPopup = React.useCallback(
    (node: HTMLDivElement | null) => {
      popupRef.current = node;
      motionRef.current = null;
      dragRef.current = null;
      const releaseLight = lightRef(node);
      if (node === null) return releaseLight;
      return () => {
        releaseLight();
        popupRef.current = null;
        motionRef.current = null;
        dragRef.current = null;
      };
    },
    [lightRef],
  );

  const handleOpenChange = React.useCallback<SheetOpenChange>(
    (next, details) => {
      const isDismiss = details.reason === "escape-key" || details.reason === "outside-press";
      if (!next && !dismissible && isDismiss) return;
      if (!next && isDismiss && (!isTopSheetLayer(popupRef.current) || isOverlayOpen())) {
        return;
      }
      if (!next && isDismiss && guardRef.current?.() === true && !confirmSheetDiscard()) return;
      onOpenChangeRef.current?.(next);
    },
    [dismissible],
  );

  const sheetContext = React.useMemo<SheetHeaderContextValue>(
    () => ({ titleId, descriptionId }),
    [titleId, descriptionId],
  );

  useScrollLock(true, { body: true });
  useSheetDismissal({
    active: true,
    rootRef: popupRef,
    onDismiss: dismiss,
    dismissible,
    trapFocus: true,
    blocked: isOverlayOpen,
  });

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    const node = event.currentTarget;
    if (!dismissible || dragRef.current !== null || event.button !== 0) return;
    if (!dragZone(event.target)) return;
    const scrollBody = node.querySelector<HTMLElement>("[data-sheet-body]");
    if (scrollBody !== null && scrollBody.scrollTop > 0) return;
    const rect = node.getBoundingClientRect();
    const motion = motionFor(node);
    const origin = grabOrigin(motion);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      grabOffset: event.clientY - rect.top,
      restingTop: rect.top - origin,
      height: rect.height,
      origin,
      motion,
      samples: [{ at: performance.now(), y: event.clientY }],
      dragging: false,
    };
    node.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    const gesture = dragRef.current;
    if (gesture === null || gesture.pointerId !== event.pointerId) return;
    const node = event.currentTarget;
    if (!gesture.dragging) {
      const dx = Math.abs(event.clientX - gesture.startX);
      const dy = Math.abs(event.clientY - gesture.startY);
      if (dx < DRAG_SLOP && dy < DRAG_SLOP) return;
      if (dx >= dy) {
        dragRef.current = null;
        releasePointer(node, event.pointerId);
        if (gesture.origin === 0) gesture.motion.finish();
        else gesture.motion.settleTo(0, 0);
        return;
      }
      gesture.dragging = true;
    }
    const raw = event.clientY - gesture.grabOffset - gesture.restingTop;
    gesture.motion.move(dragTravel(raw, dismissDistance(gesture.height)));
    gesture.samples.push({ at: performance.now(), y: event.clientY });
    if (gesture.samples.length > 32) gesture.samples.shift();
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLDivElement>): void => {
    const gesture = dragRef.current;
    if (gesture === null || gesture.pointerId !== event.pointerId) return;
    dragRef.current = null;
    releasePointer(event.currentTarget, event.pointerId);
    if (!gesture.dragging) {
      if (gesture.origin === 0) gesture.motion.finish();
      else gesture.motion.settleTo(0, 0);
      return;
    }
    const distance = dismissDistance(gesture.height);
    const raw = event.clientY - gesture.grabOffset - gesture.restingTop;
    const offset = dragTravel(raw, distance);
    gesture.samples.push({ at: performance.now(), y: event.clientY });
    const velocity = dragVelocity(gesture.samples);
    const dismissDetent = Math.max(gesture.height, distance);
    const projected = Math.max(0, projectMomentum(offset, velocity));
    const carried = nearestDetent(projected, [0, dismissDetent]) === dismissDetent;
    if (raw > 0 && (raw > distance || carried)) {
      if (!requestClose()) {
        gesture.motion.settleTo(0, velocity);
        return;
      }
      gesture.motion.exit(velocity);
      return;
    }
    gesture.motion.settleTo(0, velocity);
  };

  const handlePointerCancel = (event: React.PointerEvent<HTMLDivElement>): void => {
    const gesture = dragRef.current;
    if (gesture === null || gesture.pointerId !== event.pointerId) return;
    dragRef.current = null;
    releasePointer(event.currentTarget, event.pointerId);
    if (gesture.dragging || gesture.origin !== 0) gesture.motion.settleTo(0, 0);
    else gesture.motion.finish();
  };

  const handleLostPointerCapture = (event: React.PointerEvent<HTMLDivElement>): void => {
    handlePointerCancel(event);
  };

  const handleMotionEnd = (event: React.TransitionEvent<HTMLDivElement>): void => {
    if (event.target !== event.currentTarget) return;
    motionRef.current?.finish();
  };

  return (
    <SheetPrimitive.Root
      data-slot="sheet"
      open
      onOpenChange={handleOpenChange}
      modal={false}
      disablePointerDismissal
    >
      <SheetPortal>
        <SheetOverlay onClick={dismissible ? requestClose : undefined} />
        <SheetPrimitive.Popup
          ref={attachPopup}
          tabIndex={-1}
          initialFocus={false}
          finalFocus={false}
          aria-modal="true"
          aria-label={ariaLabel}
          aria-labelledby={title === undefined ? undefined : titleId}
          aria-describedby={description === undefined ? undefined : descriptionId}
          data-presentation="sheet"
          data-slot="sheet-bottom"
          data-detent={detent}
          data-sheet={sheet}
          data-reduced-motion={reducedMotion ? "true" : undefined}
          {...OVERLAY_SURFACE}
          className={cn(MOBILE_SHEET_CLASS, SHEET_MOTION_CLASS, DETENT_HEIGHT[detent], className)}
          style={{
            zIndex: overlayZ("modal", depth),
            ...(keyboardInset > 0
              ? { bottom: keyboardInset, maxHeight: `calc(100dvh - ${keyboardInset}px)` }
              : {}),
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerCancel}
          onLostPointerCapture={handleLostPointerCapture}
          onTransitionEnd={handleMotionEnd}
        >
          <SheetOpenEffect
            popupRef={popupRef}
            depth={depth}
            requestClose={requestClose}
            focusReturn={focusReturn}
          />
          <SheetHeaderProvider value={sheetContext}>
            <SheetLayerDepthContext.Provider value={depth + 1}>
              <div data-sheet-drag-handle="" className={DRAG_HANDLE_CLASS}>
                <span aria-hidden="true" className={DRAG_GRIP_CLASS} />
              </div>
              {title !== undefined && (
                <MobileSheetHeader
                  title={title}
                  className={STICKY_HEADER_CLASS}
                  {...(description === undefined ? {} : { description })}
                  action={headerAction}
                  {...(onBack === undefined ? {} : { onBack })}
                  {...(backLabel === undefined ? {} : { backLabel })}
                  {...(titleClassName === undefined ? {} : { titleClassName })}
                />
              )}
              <div data-sheet-body="" className={SCROLL_CLASS}>
                {children}
              </div>
              {footer !== undefined && (
                <div data-sheet-footer="" className={FOOTER_CLASS}>
                  {footer}
                </div>
              )}
            </SheetLayerDepthContext.Provider>
          </SheetHeaderProvider>
        </SheetPrimitive.Popup>
      </SheetPortal>
    </SheetPrimitive.Root>
  );
}

export {
  MobileSheet,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetOverlay,
  SheetPortal,
  SheetTitle,
  SheetTrigger,
  type SheetDetent,
  type SheetSide,
};
