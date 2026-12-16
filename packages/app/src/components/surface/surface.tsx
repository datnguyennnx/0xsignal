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

const attrsForRole = (role: SurfaceRole, nested: boolean, solid: boolean): SurfaceAttrs => {
  const key = `${role}:${nested ? "downgraded" : "native"}:${solid ? "solid" : "glass"}`;
  const cached = ROLE_ATTRS.get(key);
  if (cached !== undefined) return cached;
  const attrs = surfaceAttrs({ role, nested, solid });
  ROLE_ATTRS.set(key, attrs);
  return attrs;
};

const MOBILE_LIGHT_OPTOUT: ReadonlySet<SurfaceRole> = new Set(["pane", "card"]);
const MOBILE_SHELL = '[data-shell="mobile"]';

function useLightAttachment(
  role: SurfaceRole,
  enabled: boolean,
): (node: HTMLElement | null) => () => void {
  const skipOnMobile = enabled && MOBILE_LIGHT_OPTOUT.has(role);
  return useCallback(
    (node: HTMLElement | null) => {
      if (!enabled || node === null || typeof window === "undefined") return () => {};
      if (skipOnMobile && node.closest(MOBILE_SHELL) !== null) return () => {};
      return registerLight(node);
    },
    [enabled, skipOnMobile],
  );
}

type SurfaceBaseProps = ComponentPropsWithoutRef<"div"> & {
  radius?: SurfaceRadius;
  shape?: SurfaceShape;
  as?: ElementType;
};

export type SurfaceProps = SurfaceBaseProps & {
  surfaceRole: SurfaceRole;
  solid?: boolean;
};

export const Surface = memo(function Surface({
  surfaceRole,
  solid = false,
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
  const glassRole = recipe.glass && !solid;
  const glass = glassRole && ancestor !== "overlay";
  const nested = glassRole && !glass;

  if (DEV) {
    assertSurfacePaint(className, style, surfaceRole);
    if (nested) assertNoNestedGlass(ancestor, surfaceRole);
  }

  const lightRef = useLightAttachment(surfaceRole, recipe.light);
  const attrs = attrsForRole(surfaceRole, nested, solid);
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
