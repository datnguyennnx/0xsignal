"use client";

import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { cn } from "cn";
import { useLightRef } from "@/lib/light/use-light-ref";

import type { SurfaceRole } from "@/components/surface/role";
import { surfaceAttrs } from "@/components/surface/surface-attrs";

const TOGGLE_CLASS =
  "motion-control hit-area group/toggle inline-flex h-control min-w-(--control-h) cursor-pointer items-center justify-center gap-(--control-gap) rounded-control px-(--control-px) type-control font-medium whitespace-nowrap focus-ring aria-pressed:bg-(--selected-fill) aria-pressed:text-(--selected-ink) disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-(--state-disabled-opacity) aria-disabled:cursor-not-allowed aria-disabled:opacity-(--state-disabled-opacity) invalid-ring [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-(--icon)";

function Toggle({
  className,
  surfaceRole = "control",
  ...props
}: TogglePrimitive.Props & {
  surfaceRole?: SurfaceRole | "none";
}) {
  const lightRef = useLightRef();
  const surface = surfaceRole === "none" ? undefined : surfaceAttrs({ role: surfaceRole });

  return (
    <TogglePrimitive
      data-slot="toggle"
      data-shape="rect"
      {...surface}
      ref={lightRef}
      className={cn(TOGGLE_CLASS, className)}
      {...props}
    />
  );
}

export { Toggle };
