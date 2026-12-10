"use client";

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { cn } from "cn";
import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { CheckIcon } from "lucide-react";
import { overlayHost, overlayZ } from "./overlay-layer";

const MENU_SIDE_OFFSET = 6;
const MENU_COLLISION_PADDING = 8;
const MENU_COLLISION_AVOIDANCE = {
  side: "flip",
  align: "flip",
  fallbackAxisSide: "none",
} as const;

function DropdownMenu({ ...props }: MenuPrimitive.Root.Props) {
  return <MenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

function DropdownMenuTrigger({ ...props }: MenuPrimitive.Trigger.Props) {
  return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

function DropdownMenuContent({
  align = "start",
  alignOffset = 0,
  side = "bottom",
  sideOffset = MENU_SIDE_OFFSET,
  className,
  children,
  ...props
}: MenuPrimitive.Popup.Props &
  Pick<MenuPrimitive.Positioner.Props, "align" | "alignOffset" | "side" | "sideOffset">) {
  const surface = surfaceAttrs({ role: "overlay" });

  return (
    <MenuPrimitive.Portal container={overlayHost()}>
      <MenuPrimitive.Positioner
        style={{ zIndex: overlayZ("popover") }}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        collisionPadding={MENU_COLLISION_PADDING}
        collisionAvoidance={MENU_COLLISION_AVOIDANCE}
      >
        <MenuPrimitive.Popup
          data-slot="dropdown-menu-content"
          {...surface}
          finalFocus
          className={cn(
            "max-h-(--available-height) w-(--anchor-width) min-w-(--popover-min-w) max-w-(--available-width) overflow-x-hidden overflow-y-auto rounded-(--r-outer) p-(--menu-inset) type-data text-popover-foreground data-closed:overflow-hidden",
            className,
          )}
          {...props}
        >
          {children}
        </MenuPrimitive.Popup>
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  selected,
  "aria-current": ariaCurrent,
  children,
  ...props
}: MenuPrimitive.Item.Props & {
  inset?: boolean;
  variant?: "default" | "destructive";
  selected?: boolean;
}) {
  const isSelected = selected ?? ariaCurrent === "page";

  return (
    <MenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-inset={inset}
      data-variant={variant}
      data-selected={isSelected || undefined}
      aria-current={ariaCurrent}
      className={cn(
        "group/dropdown-menu-item relative flex h-(--menu-row-h) cursor-default items-center gap-(--control-gap) rounded-(--r-inner) px-(--control-px) type-data focus-inset select-none data-[highlighted]:bg-(--state-hover-fill) data-[highlighted]:text-foreground data-selected:bg-(--selected-fill) data-selected:text-foreground not-data-[variant=destructive]:data-[highlighted]:**:text-foreground data-inset:pl-7 data-[variant=destructive]:text-destructive data-[variant=destructive]:data-[highlighted]:bg-(--danger-bg) data-[variant=destructive]:data-[highlighted]:text-destructive data-disabled:pointer-events-none data-disabled:opacity-(--state-disabled-opacity) [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-(--icon) data-[variant=destructive]:*:[svg]:text-destructive",
        className,
      )}
      {...props}
    >
      {children}
      {isSelected ? (
        <CheckIcon
          data-slot="dropdown-menu-item-indicator"
          className="ml-auto size-icon"
          aria-hidden="true"
        />
      ) : null}
    </MenuPrimitive.Item>
  );
}

function DropdownMenuRadioGroup({ ...props }: MenuPrimitive.RadioGroup.Props) {
  return <MenuPrimitive.RadioGroup data-slot="dropdown-menu-radio-group" {...props} />;
}

function DropdownMenuRadioItem({
  className,
  children,
  inset,
  ...props
}: MenuPrimitive.RadioItem.Props & {
  inset?: boolean;
}) {
  return (
    <MenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      data-inset={inset}
      className={cn(
        "relative flex h-(--menu-row-h) cursor-default items-center gap-(--control-gap) rounded-(--r-inner) py-0 pr-8 pl-(--control-px) type-data focus-inset select-none data-[highlighted]:bg-(--state-hover-fill) data-[highlighted]:text-foreground data-[highlighted]:**:text-foreground data-checked:bg-(--selected-fill) data-checked:text-foreground data-inset:pl-7 data-disabled:pointer-events-none data-disabled:opacity-(--state-disabled-opacity) [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-(--icon)",
        className,
      )}
      {...props}
    >
      <span
        className="pointer-events-none absolute right-(--control-px) flex items-center justify-center"
        data-slot="dropdown-menu-radio-item-indicator"
      >
        <MenuPrimitive.RadioItemIndicator>
          <CheckIcon aria-hidden="true" />
        </MenuPrimitive.RadioItemIndicator>
      </span>
      {children}
    </MenuPrimitive.RadioItem>
  );
}

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
};
