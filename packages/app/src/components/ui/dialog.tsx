import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { cn } from "cn";

import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { useLightRef } from "@/lib/light/use-light-ref";
import { SheetLayerDepthContext } from "./dialog-state";
import { overlayHost, overlayZ } from "./overlay-layer";

type DialogOpenChange = NonNullable<DialogPrimitive.Root.Props["onOpenChange"]>;

/** The frame's width ladder, sized by the shape of the content. */
type DialogLayoutName = "form" | "dialog" | "split" | "workspace";

type OriginPoint = { readonly x: number; readonly y: number };

type DialogRuntime = {
  /** 0 for the page's dialog, +1 per nested modal: it drives both layer and morph. */
  depth: number;
  /** Centre of the opening trigger, captured before commit so only the popup frame is read. */
  origin: React.RefObject<OriginPoint | null>;
};

const DialogRuntimeContext = React.createContext<DialogRuntime | null>(null);

/** A body with a footer below drops its bottom pad: the popup gap owns that separation. */
const DialogHasFooterContext = React.createContext(false);

type LayeredStyle<S> =
  | React.CSSProperties
  | ((state: S) => React.CSSProperties | undefined)
  | undefined;

/** A caller style may be a state function: the layer must outrank whatever it returns. */
function withLayer<S>(style: LayeredStyle<S>, zIndex: number | string) {
  if (typeof style === "function") return (state: S) => ({ ...style(state), zIndex });
  return { ...style, zIndex };
}

/** The trigger of a change, or the focused control when the change came from code. */
function triggerOf(eventDetails: DialogPrimitive.Root.ChangeEventDetails): Element | null {
  if (eventDetails.trigger !== undefined && eventDetails.trigger !== null) {
    return eventDetails.trigger;
  }
  if (typeof document === "undefined") return null;
  const active = document.activeElement;
  if (!(active instanceof Element)) return null;
  if (active === document.body || active === document.documentElement) return null;
  return active;
}

function originOf(eventDetails: DialogPrimitive.Root.ChangeEventDetails): OriginPoint | null {
  const trigger = triggerOf(eventDetails);
  if (trigger === null) return null;
  const rect = trigger.getBoundingClientRect();
  return {
    x: Math.round(rect.left + rect.width / 2),
    y: Math.round(rect.top + rect.height / 2),
  };
}

function Dialog({
  open,
  defaultOpen,
  onOpenChange,
  children,
  ...props
}: DialogPrimitive.Root.Props) {
  const parent = React.useContext(DialogRuntimeContext);
  const sheetDepth = React.useContext(SheetLayerDepthContext);
  const isRoot = parent === null;
  const depth = isRoot ? sheetDepth : parent.depth + 1;
  const origin = React.useRef<OriginPoint | null>(null);

  const handleOpenChange = React.useCallback<DialogOpenChange>(
    (next, eventDetails) => {
      // The opening trigger is remembered for the whole cycle: the close must
      // return to the same point, and the trigger may be gone by then.
      if (next && isRoot) origin.current = originOf(eventDetails);
      onOpenChange?.(next, eventDetails);
    },
    [isRoot, onOpenChange],
  );

  const runtime = React.useMemo<DialogRuntime>(() => ({ depth, origin }), [depth, origin]);

  return (
    <DialogRuntimeContext.Provider value={runtime}>
      <DialogPrimitive.Root
        data-slot="dialog"
        {...props}
        // Controlled only when the caller owns `open`; otherwise Base UI holds the state.
        {...(open === undefined ? { defaultOpen } : { open })}
        onOpenChange={handleOpenChange}
      >
        {children}
      </DialogPrimitive.Root>
    </DialogRuntimeContext.Provider>
  );
}

function DialogPortal({ container, ...props }: DialogPrimitive.Portal.Props) {
  return (
    <DialogPrimitive.Portal
      data-slot="dialog-portal"
      container={container ?? (typeof document === "undefined" ? undefined : overlayHost())}
      {...props}
    />
  );
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({ className, style, ...props }: DialogPrimitive.Backdrop.Props) {
  const depth = React.useContext(DialogRuntimeContext)?.depth ?? 0;
  const isNested = depth > 0;

  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      // Base UI drops a nested backdrop; without it the press lands on the parent popup and never dismisses.
      forceRender={isNested}
      className={cn(
        "fixed inset-0 isolate scrim data-open:duration-(--dur-fade) data-open:animate-in data-open:fade-in-0 data-closed:duration-(--dur-scrim) data-closed:animate-out data-closed:fade-out-0",
        className,
      )}
      style={withLayer(style, overlayZ("scrim", depth))}
      {...props}
    />
  );
}

type DialogSlot = "header" | "body" | "footer";

type SlotTagged = { readonly __dialogSlot?: DialogSlot };

const SLOT_MARKER = "__dialogSlot";

function isSlotTagged(value: unknown): value is SlotTagged {
  return typeof value === "function" && SLOT_MARKER in value;
}

function isSlot(node: React.ReactNode, slot: DialogSlot): boolean {
  if (!React.isValidElement(node)) return false;
  const { type } = node;
  return isSlotTagged(type) && type[SLOT_MARKER] === slot;
}

function DialogLayout({
  children,
  layout,
}: {
  children: React.ReactNode;
  layout: DialogLayoutName;
}) {
  if (layout === "workspace") return children;

  const items = React.Children.toArray(children);
  const header = items.filter((item) => isSlot(item, "header"));
  const body = items.filter((item) => isSlot(item, "body"));
  const footer = items.filter((item) => isSlot(item, "footer"));
  const rest = items.filter(
    (item) => !isSlot(item, "header") && !isSlot(item, "body") && !isSlot(item, "footer"),
  );

  return (
    <DialogHasFooterContext.Provider value={footer.length > 0}>
      {header}
      {body.length > 0 ? body : rest.length > 0 && <DialogBody>{rest}</DialogBody>}
      {footer}
    </DialogHasFooterContext.Provider>
  );
}

function DialogContent({
  className,
  children,
  layout,
  style,
  ...props
}: DialogPrimitive.Popup.Props & {
  /** Width ladder by content shape; every layout resolves the same solid frame. */
  layout: DialogLayoutName;
}) {
  const runtime = React.useContext(DialogRuntimeContext);
  const depth = runtime?.depth ?? 0;
  const lightRef = useLightRef();
  const popupRef = React.useRef<HTMLDivElement | null>(null);
  const attachPopup = React.useCallback(
    (node: HTMLDivElement | null) => {
      popupRef.current = node;
      return lightRef(node);
    },
    [lightRef],
  );
  const surface = surfaceAttrs({ role: "overlay", solid: true });

  // The frame's own scale reads `--transform-origin`, so the surface leaves toward
  // the control that opened it instead of the screen centre.
  const origin = runtime?.origin;
  React.useLayoutEffect(() => {
    const popup = popupRef.current;
    if (popup === null) return;
    const point = origin?.current ?? null;
    if (point === null) {
      popup.style.removeProperty("--transform-origin");
      return;
    }
    const frame = popup.getBoundingClientRect();
    const x = Math.round(point.x - frame.left);
    const y = Math.round(point.y - frame.top);
    popup.style.setProperty("--transform-origin", `${x}px ${y}px`);
  }, [origin]);

  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        data-layout={layout}
        finalFocus
        // The surface takes the open focus: no field is focused (and no focus ring painted) on open.
        initialFocus={popupRef}
        tabIndex={-1}
        {...surface}
        ref={attachPopup}
        className={cn(
          "fixed inset-0 m-auto flex max-h-[85vh] flex-col gap-0 overflow-hidden rounded-overlay p-0 type-body text-popover-foreground",
          "pointer-fine:data-starting-style:transform-none! pointer-fine:data-ending-style:transform-none!",
          "[&_h1]:m-0 [&_h2]:m-0 [&_h3]:m-0",
          layout === "workspace" ? "h-(--workspace-h)" : "h-fit",
          className,
        )}
        style={withLayer(style, overlayZ("modal", depth))}
        {...props}
      >
        <DialogLayout layout={layout}>{children}</DialogLayout>
      </DialogPrimitive.Popup>
    </DialogPortal>
  );
}

const DialogHeader = Object.assign(
  function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
    return (
      <div
        data-slot="dialog-header"
        className={cn(
          "flex shrink-0 flex-col gap-inline px-(--panel-pad) pt-(--panel-pad)",
          className,
        )}
        {...props}
      />
    );
  },
  { __dialogSlot: "header" as const },
);

const DialogBody = Object.assign(
  function DialogBody({ className, ...props }: React.ComponentProps<"div">) {
    const hasFooter = React.useContext(DialogHasFooterContext);

    return (
      <div
        data-slot="dialog-body"
        className={cn(
          "min-h-0 flex-1 space-y-(--gap-stack) overflow-y-auto px-(--panel-pad)",
          hasFooter ? "pb-0" : "pb-(--panel-pad)",
          className,
        )}
        {...props}
      />
    );
  },
  { __dialogSlot: "body" as const },
);

const DialogFooter = Object.assign(
  function DialogFooter({ className, children, ...props }: React.ComponentProps<"div">) {
    return (
      <div
        data-slot="dialog-footer"
        className={cn(
          "flex shrink-0 flex-col-reverse gap-(--control-gap) px-(--panel-pad) pb-(--panel-pad) sm:flex-row sm:justify-end",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    );
  },
  { __dialogSlot: "footer" as const },
);

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("type-title font-semibold", className)}
      {...props}
    />
  );
}

function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "type-body text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

/** Keeps a header action in flow with the title, so neither can sit over the description. */
function DialogTitleRow({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-title-row"
      className={cn("flex items-center justify-between gap-inline", className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTitleRow,
};
