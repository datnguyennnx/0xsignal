import {
  createContext,
  memo,
  useCallback,
  useContext,
  type ComponentPropsWithoutRef,
  type ElementType,
  type JSX,
} from "react";
import { cn } from "cn";
import { registerLight } from "@/lib/light/registry";
import { assertNoNestedGlass, assertSurfacePaint } from "./paint-guard";
import { resolveSurfaceRole, type SurfaceRole } from "./role";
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
  chrome: "overlay",
  pill: "chip",
};

const ROLE_SHAPE: Partial<Record<SurfaceRole, SurfaceShape>> = {
  control: "capsule",
  pill: "capsule",
};

const RADIUS_CLASS: Partial<Record<SurfaceRadius, string>> = {
  panel: "rounded-panel",
  overlay: "rounded-overlay",
  chip: "rounded-chip",
};

const SurfaceAncestry = createContext<SurfaceRole | null>(null);

const ROLE_ATTRS = new Map<string, SurfaceAttrs>();

const attrsForRole = (role: SurfaceRole, nested: boolean): SurfaceAttrs => {
  const key = `${role}:${nested ? "downgraded" : "native"}`;
  const cached = ROLE_ATTRS.get(key);
  if (cached !== undefined) return cached;
  const attrs = surfaceAttrs({ role, nested });
  ROLE_ATTRS.set(key, attrs);
  return attrs;
};

function useLightAttachment(enabled: boolean): (node: HTMLElement | null) => () => void {
  return useCallback(
    (node: HTMLElement | null) => {
      if (!enabled || node === null || typeof window === "undefined") return () => {};
      return registerLight(node);
    },
    [enabled],
  );
}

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
  const recipe = resolveSurfaceRole(surfaceRole);
  const ancestor = useContext(SurfaceAncestry);
  const glass = recipe.glass && ancestor !== "overlay";
  const nested = recipe.glass && !glass;

  if (DEV) {
    assertSurfacePaint(className, style, surfaceRole);
    if (nested) assertNoNestedGlass(ancestor, surfaceRole);
  }

  const lightRef = useLightAttachment(recipe.light);
  const attrs = attrsForRole(surfaceRole, nested);
  const resolvedRadius = radius ?? ROLE_RADIUS[surfaceRole];
  const radiusClass = RADIUS_CLASS[resolvedRadius];
  const shape = shapeProp ?? ROLE_SHAPE[surfaceRole];

  return (
    <SurfaceAncestry.Provider value={glass ? surfaceRole : ancestor}>
      <Component
        {...rest}
        {...attrs}
        ref={lightRef}
        data-radius={resolvedRadius}
        data-shape={shape}
        className={cn(radiusClass, className)}
        style={style}
      >
        {children}
      </Component>
    </SurfaceAncestry.Provider>
  );
});
