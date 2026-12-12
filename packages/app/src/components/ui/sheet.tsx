import * as React from "react";
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog";
import { cn } from "cn";
import { XIcon } from "lucide-react";

import {
  FOCUSABLE_SELECTOR,
  isOverlayOpen,
  isTopSheetLayer,
  registerSheetLayer,
  useScrollLock,
  useSheetDismissal,
  useSheetFocusReturn,
  type SheetId,
} from "@/components/overlays/sheet-contract";
import {
  SheetHeader as MobileSheetHeader,
  SheetHeaderProvider,
  type SheetHeaderContextValue,
} from "@/components/overlays/sheet-header";
import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { Button } from "@/components/ui/button";
import { useLightRef } from "@/lib/light/use-light-ref";

import { overlayHost, overlayZ } from "./overlay-layer";

type SheetSide = "top" | "right" | "bottom" | "left";

type SheetDetent = "compact" | "medium" | "large" | "full";

const OVERLAY_SURFACE = surfaceAttrs({ role: "overlay" });

const SHEET_SIDE_CLASS: Record<SheetSide, string> = {
  top: "inset-x-0 top-0 max-h-[85dvh] rounded-b-[var(--radius-overlay)] border-b motion-safe:data-open:slide-in-from-top-2",
  right:
    "inset-y-0 right-0 h-full w-3/4 max-w-sm rounded-l-[var(--radius-overlay)] border-l motion-safe:data-open:slide-in-from-right-2",
  bottom:
    "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-[var(--radius-overlay)] border-t pb-[env(safe-area-inset-bottom)] motion-safe:data-open:slide-in-from-bottom-2",
  left: "inset-y-0 left-0 h-full w-3/4 max-w-sm rounded-r-[var(--radius-overlay)] border-r motion-safe:data-open:slide-in-from-left-2",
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
  large: "max-h-[88dvh]",
  full: "h-[100dvh] max-h-none",
};

const MOBILE_SHEET_CLASS =
  "fixed inset-x-0 bottom-0 flex h-fit flex-col overflow-hidden rounded-t-[var(--radius-overlay)] border-t border-border/60 pb-[env(safe-area-inset-bottom)] type-body text-popover-foreground outline-none [--surface-fill:var(--menu-sheet-fill)] motion-safe:fade-in-0";
const DRAG_HANDLE_CLASS = "flex min-h-11 shrink-0 touch-none items-center justify-center";
const DRAG_GRIP_CLASS = "h-1 w-10 rounded-full bg-foreground/20";
const SCROLL_CLASS = "min-h-0 overflow-y-auto overscroll-contain px-(--panel-pad) pb-(--space-3)";
const STICKY_HEADER_CLASS = "sticky top-0 z-10 touch-none";
const FOOTER_CLASS = "shrink-0 border-t border-border/40 p-(--panel-pad)";

const DRAG_SLOP = 8;
const DRAG_DISMISS_FRACTION = 0.25;
const DRAG_DISMISS_MIN = 72;
const DRAG_DISMISS_VELOCITY = 0.6;
const DRAG_VELOCITY_WINDOW_MS = 100;
const DRAG_VELOCITY_MIN_SPAN_MS = 8;
const DRAG_RUBBER_BAND = 160;
const DRAG_SETTLE_MS = 260;
const DRAG_INTERACTIVE_SELECTOR =
  'button, a[href], input, select, textarea, [role="button"], [contenteditable="true"]';
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia(REDUCED_MOTION_QUERY).matches;
  });

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return () => {};
    }
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const update = (): void => {
      setReduced(query.matches);
    };
    update();
    query.addEventListener("change", update);
    return () => {
      query.removeEventListener("change", update);
    };
  }, []);

  return reduced;
}

interface DragSample {
  readonly at: number;
  readonly y: number;
}

interface SheetDrag {
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  readonly grabOffset: number;
  readonly restingTop: number;
  readonly height: number;
  readonly origin: number;
  readonly samples: DragSample[];
  dragging: boolean;
}

function dragZone(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest("[data-sheet-drag-handle]") !== null) return true;
  if (target.closest("[data-sheet-header]") === null) return false;
  return target.closest(DRAG_INTERACTIVE_SELECTOR) === null;
}

function translateOffset(transform: string): number {
  const matrix = /^matrix(3d)?\(([^)]+)\)$/.exec(transform);
  if (matrix !== null) {
    const parts = matrix[2].split(",").map(Number);
    const offset = matrix[1] === undefined ? parts[5] : parts[13];
    return offset !== undefined && Number.isFinite(offset) ? offset : 0;
  }
  const translateY = /translateY\(\s*(-?[\d.]+)px\s*\)/.exec(transform);
  if (translateY !== null) return Number(translateY[1]);
  const translate3d = /translate3d\(\s*[^,]+,\s*(-?[\d.]+)px/.exec(transform);
  return translate3d === null ? 0 : Number(translate3d[1]);
}

function presentationOffset(node: HTMLElement): number {
  if (typeof window === "undefined") return translateOffset(node.style.transform);
  const computed = translateOffset(window.getComputedStyle(node).transform);
  return computed === 0 ? translateOffset(node.style.transform) : computed;
}

function grabOrigin(node: HTMLElement, before: DOMRect): number {
  node.style.animation = "none";
  node.style.opacity = "1";
  return presentationOffset(node) + (before.top - node.getBoundingClientRect().top);
}

function rubberBand(distance: number): number {
  return (distance * DRAG_RUBBER_BAND) / (DRAG_RUBBER_BAND + distance);
}

function dragTravel(raw: number, dismissAt: number): number {
  if (raw < 0) return -rubberBand(-raw);
  if (raw <= dismissAt) return raw;
  return dismissAt + rubberBand(raw - dismissAt);
}

function dismissDistance(height: number): number {
  return Math.max(DRAG_DISMISS_MIN, height * DRAG_DISMISS_FRACTION);
}

function dragVelocity(samples: readonly DragSample[]): number {
  const last = samples.at(-1);
  if (last === undefined) return 0;
  const windowStart = last.at - DRAG_VELOCITY_WINDOW_MS;
  const first = samples.find((sample) => sample.at >= windowStart) ?? last;
  const elapsed = last.at - first.at;
  if (elapsed < DRAG_VELOCITY_MIN_SPAN_MS) return 0;
  return (last.y - first.y) / elapsed;
}

function settleSheet(node: HTMLElement, reduced: boolean): void {
  if (reduced) {
    node.style.transitionProperty = "none";
    node.style.transitionDuration = "0ms";
    node.style.transform = "";
    return;
  }
  node.style.transitionProperty = "transform";
  node.style.transitionDuration = `${DRAG_SETTLE_MS}ms`;
  node.style.transitionTimingFunction = "var(--spring-snap)";
  node.style.transform = "translateY(0px)";
}

function handleSettleEnd(event: React.TransitionEvent<HTMLDivElement>): void {
  if (event.target !== event.currentTarget || event.propertyName !== "transform") return;
  const node = event.currentTarget;
  node.style.transitionProperty = "";
  node.style.transitionDuration = "";
  node.style.transitionTimingFunction = "";
  node.style.transform = "";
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
  showCloseButton = true,
  ...props
}: SheetPrimitive.Popup.Props & {
  side?: SheetSide;
  showCloseButton?: boolean;
}) {
  const lightRef = useLightRef();

  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        data-side={side}
        data-glass="thick"
        ref={lightRef}
        {...OVERLAY_SURFACE}
        className={cn(
          "fixed z-50 flex flex-col overflow-y-auto overscroll-contain border-border/60 type-body text-popover-foreground outline-none",
          SHEET_SIDE_CLASS[side],
          SHEET_MOTION_CLASS,
          className,
        )}
        style={{ zIndex: overlayZ("modal") }}
        {...props}
      >
        {children}
        {showCloseButton && (
          <SheetClose
            aria-label="Close"
            render={
              <Button
                variant="dismiss"
                size="icon"
                className="absolute top-(--space-2) right-(--panel-pad)"
              />
            }
          >
            <XIcon />
          </SheetClose>
        )}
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
  readonly description?: React.ReactNode;
  readonly detent?: SheetDetent;
  readonly dismissible?: boolean;
  readonly children?: React.ReactNode;
  readonly footer?: React.ReactNode;
  readonly className?: string;
  readonly sheet?: SheetId;
  readonly headerAction?: React.ReactNode;
}

function MobileSheet({
  open,
  onOpenChange,
  title,
  description,
  detent = "large",
  dismissible = true,
  children,
  footer,
  className,
  sheet,
  headerAction,
}: MobileSheetProps) {
  const titleId = React.useId();
  const descriptionId = React.useId();
  const reducedMotion = usePrefersReducedMotion();
  const popupRef = React.useRef<HTMLDivElement | null>(null);
  const focusReturn = useSheetFocusReturn();
  const lightRef = useLightRef();

  const onOpenChangeRef = React.useRef(onOpenChange);
  React.useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  const requestClose = React.useCallback((): void => {
    onOpenChangeRef.current?.(false);
  }, []);

  const attachPopup = React.useCallback(
    (node: HTMLDivElement | null) => {
      popupRef.current = node;
      const releaseLight = lightRef(node);
      if (node === null) return releaseLight;
      const releaseLayer = registerSheetLayer(node);
      const releaseFocus = focusReturn.attach(node);
      const target = node.querySelector<HTMLElement>(FOCUSABLE_SELECTOR) ?? node;
      target.focus();
      return () => {
        releaseFocus();
        releaseLayer();
        releaseLight();
      };
    },
    [focusReturn, lightRef],
  );

  const handleOpenChange = React.useCallback<SheetOpenChange>(
    (next, details) => {
      const isDismiss = details.reason === "escape-key" || details.reason === "outside-press";
      if (!next && !dismissible && isDismiss) return;
      if (!next && isDismiss && (!isTopSheetLayer(popupRef.current) || isOverlayOpen())) {
        return;
      }
      onOpenChangeRef.current?.(next);
    },
    [dismissible],
  );

  const sheetContext = React.useMemo<SheetHeaderContextValue>(
    () => ({ titleId, descriptionId, requestClose }),
    [titleId, descriptionId, requestClose],
  );

  useScrollLock(open, { body: true });
  useSheetDismissal({
    active: open,
    rootRef: popupRef,
    onDismiss: requestClose,
    dismissible,
    trapFocus: true,
    blocked: isOverlayOpen,
  });

  const dragRef = React.useRef<SheetDrag | null>(null);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    const node = event.currentTarget;
    if (!dismissible || dragRef.current !== null || event.button !== 0) return;
    if (!dragZone(event.target)) return;
    const scrollBody = node.querySelector<HTMLElement>("[data-sheet-body]");
    if (scrollBody !== null && scrollBody.scrollTop > 0) return;
    const rect = node.getBoundingClientRect();
    const origin = grabOrigin(node, rect);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      grabOffset: event.clientY - rect.top,
      restingTop: rect.top - origin,
      height: rect.height,
      origin,
      samples: [{ at: performance.now(), y: event.clientY }],
      dragging: false,
    };
    node.setPointerCapture(event.pointerId);
    node.style.transitionProperty = "none";
    node.style.transitionDuration = "0ms";
    node.style.transform = `translateY(${origin}px)`;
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
        settleSheet(node, reducedMotion);
        return;
      }
      gesture.dragging = true;
      node.style.animation = "none";
      node.style.opacity = "1";
    }
    const raw = event.clientY - gesture.grabOffset - gesture.restingTop;
    const offset = dragTravel(raw, dismissDistance(gesture.height));
    node.style.transform = `translateY(${offset.toFixed(2)}px)`;
    gesture.samples.push({ at: performance.now(), y: event.clientY });
    if (gesture.samples.length > 32) gesture.samples.shift();
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLDivElement>): void => {
    const gesture = dragRef.current;
    if (gesture === null || gesture.pointerId !== event.pointerId) return;
    dragRef.current = null;
    const node = event.currentTarget;
    releasePointer(node, event.pointerId);
    if (!gesture.dragging) {
      if (gesture.origin !== 0) settleSheet(node, reducedMotion);
      return;
    }
    const raw = event.clientY - gesture.grabOffset - gesture.restingTop;
    gesture.samples.push({ at: performance.now(), y: event.clientY });
    const flung = dragVelocity(gesture.samples) > DRAG_DISMISS_VELOCITY && raw > DRAG_SLOP;
    if (raw > 0 && (raw > dismissDistance(gesture.height) || flung)) {
      node.style.transitionProperty = "none";
      node.style.transitionDuration = "0ms";
      node.style.transform = "";
      requestClose();
      return;
    }
    settleSheet(node, reducedMotion);
  };

  const handlePointerCancel = (event: React.PointerEvent<HTMLDivElement>): void => {
    const gesture = dragRef.current;
    if (gesture === null || gesture.pointerId !== event.pointerId) return;
    dragRef.current = null;
    releasePointer(event.currentTarget, event.pointerId);
    if (gesture.dragging || gesture.origin !== 0) settleSheet(event.currentTarget, reducedMotion);
  };

  const handleLostPointerCapture = (event: React.PointerEvent<HTMLDivElement>): void => {
    handlePointerCancel(event);
  };

  if (!open) return null;

  return (
    <SheetPrimitive.Root
      data-slot="sheet"
      open={open}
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
          aria-labelledby={title === undefined ? undefined : titleId}
          aria-describedby={description === undefined ? undefined : descriptionId}
          data-presentation="sheet"
          data-slot="sheet-bottom"
          data-glass="thick"
          data-detent={detent}
          data-sheet={sheet}
          data-reduced-motion={reducedMotion ? "true" : undefined}
          {...OVERLAY_SURFACE}
          className={cn(MOBILE_SHEET_CLASS, SHEET_MOTION_CLASS, DETENT_HEIGHT[detent], className)}
          style={{ zIndex: overlayZ("modal") }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerCancel}
          onLostPointerCapture={handleLostPointerCapture}
          onTransitionEnd={handleSettleEnd}
        >
          <SheetHeaderProvider value={sheetContext}>
            <div data-sheet-drag-handle="" className={DRAG_HANDLE_CLASS}>
              <span aria-hidden="true" className={DRAG_GRIP_CLASS} />
            </div>
            {title !== undefined && (
              <MobileSheetHeader
                title={title}
                className={STICKY_HEADER_CLASS}
                {...(description === undefined ? {} : { description })}
                action={headerAction}
              />
            )}
            <div data-sheet-body="" className={cn(SCROLL_CLASS, detent === "full" && "flex-1")}>
              {children}
            </div>
            {footer !== undefined && (
              <div data-sheet-footer="" className={FOOTER_CLASS}>
                {footer}
              </div>
            )}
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
