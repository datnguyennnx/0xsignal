export const SURFACE_ROLES = ["page", "pane", "card", "control", "well", "overlay"] as const;

export type SurfaceRole = (typeof SURFACE_ROLES)[number];

export type SunRole = Exclude<SurfaceRole, "page">;

export const SUN_ROLES: readonly SunRole[] = SURFACE_ROLES.filter(
  (role): role is SunRole => role !== "page",
);

export type Material = "thin" | "regular" | "thick" | "chrome" | "opaque";

export type Elevation = 0 | 1 | 2;

export interface SurfaceRecipe {
  readonly role: SurfaceRole;
  readonly material: Material;
  readonly elevation: Elevation;
  readonly blur: boolean;
}

const RECIPE: Record<SurfaceRole, Omit<SurfaceRecipe, "role">> = {
  page: { material: "opaque", elevation: 0, blur: false },
  pane: { material: "thin", elevation: 0, blur: true },
  card: { material: "regular", elevation: 1, blur: true },
  control: { material: "chrome", elevation: 1, blur: false },
  well: { material: "opaque", elevation: 0, blur: false },
  overlay: { material: "thick", elevation: 2, blur: true },
};

export function resolveSurfaceRole(role: SurfaceRole): SurfaceRecipe {
  return { role, ...RECIPE[role] };
}
