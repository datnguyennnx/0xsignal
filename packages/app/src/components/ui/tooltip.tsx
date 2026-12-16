"use client";

import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import { cn } from "cn";
import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { overlayHost, overlayZ } from "./overlay-layer";

const TOOLTIP_SIDE_OFFSET = 6;
const TOOLTIP_COLLISION_PADDING = 8;
const TOOLTIP_COLLISION_AVOIDANCE = {
  side: "flip",
  align: "shift",
  fallbackAxisSide: "end",
} as const;

function TooltipProvider({ delay = 0, ...props }: TooltipPrimitive.Provider.Props) {
  return <TooltipPrimitive.Provider data-slot="tooltip-provider" delay={delay} {...props} />;
}

function Tooltip({ ...props }: TooltipPrimitive.Root.Props) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />;
}

function TooltipTrigger({ ...props }: TooltipPrimitive.Trigger.Props) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
}

function TooltipContent({
  className,
  side = "top",
  sideOffset = TOOLTIP_SIDE_OFFSET,
  align = "center",
  alignOffset = 0,
  children,
  ...props
}: TooltipPrimitive.Popup.Props &
  Pick<TooltipPrimitive.Positioner.Props, "align" | "alignOffset" | "side" | "sideOffset">) {
  const surface = surfaceAttrs({ role: "overlay", solid: true });

  return (
    <TooltipPrimitive.Portal container={overlayHost()}>
      <TooltipPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        collisionPadding={TOOLTIP_COLLISION_PADDING}
        collisionAvoidance={TOOLTIP_COLLISION_AVOIDANCE}
        style={{ zIndex: overlayZ("tooltip") }}
      >
        <TooltipPrimitive.Popup
          data-slot="tooltip-content"
          {...surface}
          className={cn(
            "inline-flex w-fit max-w-[min(clamp(14rem,18vw,24rem),var(--available-width))] items-center gap-(--control-gap) rounded-(--r-outer) px-2 py-1 type-data text-popover-foreground has-data-[slot=kbd]:pr-1 **:data-[slot=kbd]:relative **:data-[slot=kbd]:rounded-(--r-inner)",
            className,
          )}
          {...props}
        >
          {children}
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
