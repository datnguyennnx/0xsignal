import { useCallback } from "react";
import { registerLight } from "./registry";

export function useLightRef(): (node: HTMLElement | null) => () => void {
  return useCallback((node: HTMLElement | null) => {
    if (node === null || typeof window === "undefined") return () => {};
    return registerLight(node);
  }, []);
}
