export type FormFactor = "compact" | "medium" | "expanded";

/** Lower bound of the medium range; mirrors the 48rem CSS breakpoint. */
export const MEDIUM_MIN_WIDTH_REM = 48;

/** Lower bound of the expanded range; mirrors the 64rem CSS breakpoint. */
export const EXPANDED_MIN_WIDTH_REM = 64;

/** CSS pixels per rem used when the viewport must be read without `matchMedia`. */
export const PX_PER_REM = 16;

export function formFactorForWidth(widthRem: number): FormFactor {
  if (widthRem < MEDIUM_MIN_WIDTH_REM) return "compact";
  if (widthRem < EXPANDED_MIN_WIDTH_REM) return "medium";
  return "expanded";
}
