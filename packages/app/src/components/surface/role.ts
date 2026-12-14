export const SURFACE_ROLES = ["page", "pane", "card", "control", "well", "overlay"] as const;

export const GLASS_SURFACE_ROLES = ["chrome", "pill"] as const;

export const ALL_SURFACE_ROLES = [...SURFACE_ROLES, ...GLASS_SURFACE_ROLES] as const;

export type SurfaceRole = (typeof ALL_SURFACE_ROLES)[number];

export type GlassRole = Extract<SurfaceRole, "chrome" | "pill" | "overlay">;

export type ContentRole = Exclude<SurfaceRole, GlassRole>;

export type SunRole = Exclude<SurfaceRole, "page" | "chrome" | "pill">;

export const SUN_ROLES: readonly SunRole[] = SURFACE_ROLES.filter(
  (role): role is SunRole => role !== "page",
);

export type Material = "thin" | "regular" | "thick" | "chrome" | "opaque";

export type Elevation = 0 | 1 | 2;

interface SurfaceRecipeBase {
  readonly role: SurfaceRole;
  readonly light: boolean;
  readonly blur: boolean;
}

export interface ContentRecipe extends SurfaceRecipeBase {
  readonly role: ContentRole;
  readonly glass: false;
}

export interface GlassRecipe extends SurfaceRecipeBase {
  readonly role: GlassRole;
  readonly glass: true;
  readonly material: Material;
  readonly elevation: Elevation;
}

export type SurfaceRecipe = ContentRecipe | GlassRecipe;

const CONTENT_RECIPE: Record<ContentRole, Omit<ContentRecipe, "role" | "glass">> = {
  page: { light: false, blur: false },
  pane: { light: true, blur: false },
  card: { light: true, blur: false },
  control: { light: true, blur: false },
  well: { light: true, blur: false },
};

const GLASS_RECIPE: Record<GlassRole, Omit<GlassRecipe, "role" | "glass">> = {
  overlay: { light: true, blur: true, material: "thick", elevation: 2 },
  chrome: { light: true, blur: true, material: "chrome", elevation: 1 },
  pill: { light: true, blur: true, material: "thin", elevation: 1 },
};

const GLASS_ROLE_SET: ReadonlySet<SurfaceRole> = new Set(["overlay", "chrome", "pill"]);

export function resolveSurfaceRole(role: GlassRole): GlassRecipe;
export function resolveSurfaceRole(role: ContentRole): ContentRecipe;
export function resolveSurfaceRole(role: SurfaceRole): SurfaceRecipe;
export function resolveSurfaceRole(role: SurfaceRole): SurfaceRecipe {
  if (isGlassRole(role)) return { role, glass: true, ...GLASS_RECIPE[role] };
  return { role, glass: false, ...CONTENT_RECIPE[role] };
}

export function isGlassRole(role: SurfaceRole): role is GlassRole {
  return GLASS_ROLE_SET.has(role);
}

export function isContentRole(role: SurfaceRole): role is ContentRole {
  return !GLASS_ROLE_SET.has(role);
}
