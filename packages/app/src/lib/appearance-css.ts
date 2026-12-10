import {
  AMBIENT_SPEC,
  DEFAULT_APPEARANCE,
  NOISE_SPEC,
  PARALLAX_SPEC,
  SUN_AZIMUTH_SPEC,
  SUN_ELEVATION_SPEC,
  clampToSpec,
  sanitizeMaterial,
  type AppearanceMode,
  type AppearancePrefs,
  type MaterialPrefs,
  type WallpaperPrefs,
} from "./appearance-schema";
import { SUN, SUN_GAINS, SUN_ROLES } from "./light/sun";

const WALLPAPER_URLS: Record<AppearanceMode, string> = {
  light: "/wallpapers/light-sage-field.webp",
  dark: "/wallpapers/dark-sage-field.webp",
};

const wallpaperImage = (wallpaper: WallpaperPrefs, mode: AppearanceMode): string =>
  wallpaper.preset === "sage"
    ? `url("${WALLPAPER_URLS[mode]}")`
    : "linear-gradient(transparent, transparent)";

export function appearanceCssVars(
  prefs: AppearancePrefs,
  mode: AppearanceMode = "light",
): Record<string, string> {
  const vars: Record<string, string> = {
    "--light-azimuth": `${clampToSpec(prefs.sunAzimuth, SUN_AZIMUTH_SPEC, SUN.bearing)}deg`,
    "--light-sun-elevation": `${clampToSpec(prefs.sunElevation, SUN_ELEVATION_SPEC, SUN.elevation)}deg`,
    "--light-ambient": String(
      clampToSpec(prefs.ambientIntensity, AMBIENT_SPEC, DEFAULT_APPEARANCE.ambientIntensity),
    ),
    "--light-noise": String(clampToSpec(prefs.noise, NOISE_SPEC, DEFAULT_APPEARANCE.noise)),
    "--wallpaper-image": wallpaperImage(prefs.wallpaper, mode),
  };
  for (const role of SUN_ROLES) {
    vars[`--light-parallax-k-${role}`] = String(
      clampToSpec(prefs.parallax[role], PARALLAX_SPEC, SUN_GAINS[role]),
    );
  }
  return vars;
}

export function materialCssVars(material: MaterialPrefs): Record<string, string> {
  const {
    materialAlpha: alpha,
    materialBlur: blur,
    materialSaturation: saturation,
    materialTint: tint,
    materialSpecular: specular,
    materialRefraction: refraction,
    materialEdge: edge,
    materialSheen: sheen,
    scrim,
  } = sanitizeMaterial(material);

  return {
    "--material-alpha": String(alpha),
    "--material-blur": `${blur}px`,
    "--material-saturate": String(saturation),
    "--material-tint-alpha": String(tint),
    "--material-specular": String(specular),
    "--material-refraction": String(refraction),
    "--material-edge": String(edge),
    "--material-sheen": String(sheen),
    "--scrim-strength": String(scrim),
  };
}
