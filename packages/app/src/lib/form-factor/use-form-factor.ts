import { useSyncExternalStore } from "react";

import type { FormFactor } from "./form-factor";
import {
  EXPANDED_MIN_WIDTH_REM,
  MEDIUM_MIN_WIDTH_REM,
  PX_PER_REM,
  formFactorForWidth,
} from "./form-factor";

const EXPANDED_QUERY = `(min-width: ${EXPANDED_MIN_WIDTH_REM}rem)`;
const MEDIUM_QUERY = `(min-width: ${MEDIUM_MIN_WIDTH_REM}rem)`;

const readFormFactor = (): FormFactor => {
  if (typeof window === "undefined") return "compact";
  if (typeof window.matchMedia !== "function") {
    return formFactorForWidth(window.innerWidth / PX_PER_REM);
  }

  if (window.matchMedia(EXPANDED_QUERY).matches) return "expanded";
  if (window.matchMedia(MEDIUM_QUERY).matches) return "medium";
  return "compact";
};

const subscribeToViewport = (onStoreChange: () => void): (() => void) => {
  if (typeof window === "undefined") return () => {};
  if (typeof window.matchMedia !== "function") {
    window.addEventListener("resize", onStoreChange);
    return () => {
      window.removeEventListener("resize", onStoreChange);
    };
  }

  const mediaQueries = [window.matchMedia(MEDIUM_QUERY), window.matchMedia(EXPANDED_QUERY)];
  for (const mediaQuery of mediaQueries) mediaQuery.addEventListener("change", onStoreChange);

  return () => {
    for (const mediaQuery of mediaQueries) {
      mediaQuery.removeEventListener("change", onStoreChange);
    }
  };
};

/** Current layout class, derived from viewport width only (never the user agent). */
export function useFormFactor(): FormFactor {
  return useSyncExternalStore(subscribeToViewport, readFormFactor, readFormFactor);
}
