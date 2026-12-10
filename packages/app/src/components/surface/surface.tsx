import { memo, type ComponentPropsWithoutRef, type ElementType, type JSX } from "react";
import { cn } from "cn";
import { useLightRef } from "@/lib/light/use-light-ref";
import { assertSurfacePaint } from "./paint-guard";
import type { SurfaceRole } from "./role";
import { surfaceAttrs, type SurfaceAttrs } from "./surface-attrs";

type SurfaceRadius = "panel" | "overlay" | "control" | "chip";

type SurfaceShape = "rect" | "capsule";

const DEV = import.meta.env.DEV;

const ROLE_RADIUS: Record<SurfaceRole, SurfaceRadius> = {
  page: "panel",
  pane: "panel",
  card: "panel",
  control: "control",
  well: "control",
  overlay: "overlay",
};

const ROLE_SHAPE: Partial<Record<SurfaceRole, SurfaceShape>> = {
  control: "capsule",
};

const RADIUS_CLASS: Partial<Record<SurfaceRadius, string>> = {
  panel: "rounded-panel",
  overlay: "rounded-overlay",
  chip: "rounded-chip",
};

const ROLE_ATTRS = new Map<SurfaceRole, SurfaceAttrs>();

const attrsForRole = (role: SurfaceRole): SurfaceAttrs => {
  const cached = ROLE_ATTRS.get(role);
  if (cached !== undefined) return cached;
  const attrs = surfaceAttrs({ role });
  ROLE_ATTRS.set(role, attrs);
  return attrs;
};

type SurfaceBaseProps = ComponentPropsWithoutRef<"div"> & {
  radius?: SurfaceRadius;
  shape?: SurfaceShape;
  as?: ElementType;
};

export type SurfaceProps = SurfaceBaseProps & {
  surfaceRole: SurfaceRole;
};

export const Surface = memo(function Surface({
  surfaceRole,
  radius,
  shape: shapeProp,
  as,
  className,
  style,
  children,
  ...rest
}: SurfaceProps): JSX.Element {
  const Component: ElementType = as ?? "div";
  const lightRef = useLightRef();

  if (DEV) assertSurfacePaint(className, style);

  const attrs = attrsForRole(surfaceRole);
  const resolvedRadius = radius ?? ROLE_RADIUS[surfaceRole];
  const radiusClass = RADIUS_CLASS[resolvedRadius];
  const shape = shapeProp ?? ROLE_SHAPE[surfaceRole];

  return (
    <Component
      {...rest}
      {...attrs}
      ref={surfaceRole === "page" ? undefined : lightRef}
      data-radius={resolvedRadius}
      data-shape={shape}
      className={cn(radiusClass, className)}
      style={style}
    >
      {children}
    </Component>
  );
});
