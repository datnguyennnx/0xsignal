import { resolveSurfaceRole, type Elevation, type Material, type SurfaceRole } from "./role";

export interface SurfaceAttrs {
  "data-role": SurfaceRole;
  "data-material": Material;
  "data-elevation": Elevation;
}

export function surfaceAttrs(input: { role: SurfaceRole }): SurfaceAttrs {
  const recipe = resolveSurfaceRole(input.role);

  return {
    "data-role": recipe.role,
    "data-material": recipe.material,
    "data-elevation": recipe.elevation,
  };
}
