import { resolveSurfaceRole, type Elevation, type Material, type SurfaceRole } from "./role";

export interface SurfaceAttrs {
  "data-role": SurfaceRole;
  "data-light"?: "true";
  "data-material"?: Material;
  "data-elevation"?: Elevation;
}

/**
 * Light and glass are independent: content carries `data-light` and no material, and a glass role
 * nested in an overlay drops its material so glass never stacks on glass.
 */
export function surfaceAttrs(input: {
  role: SurfaceRole;
  nested?: boolean;
  solid?: boolean;
}): SurfaceAttrs {
  const recipe = resolveSurfaceRole(input.role);

  if (!recipe.glass || input.nested === true || input.solid === true) {
    return recipe.light
      ? { "data-role": recipe.role, "data-light": "true" }
      : { "data-role": recipe.role };
  }

  return {
    "data-role": recipe.role,
    "data-light": "true",
    "data-material": recipe.material,
    "data-elevation": recipe.elevation,
  };
}
