import * as React from "react";
import { createPortal } from "react-dom";

import { overlayHost, overlayZ } from "@/components/ui/overlay-layer";

import { useOverlay } from "./overlay-provider";

const DIALOG_RESET_CLASS =
  "static m-0 h-auto w-auto max-w-none border-0 bg-transparent p-0 text-inherit";

export function OverlayHost() {
  const { entries, closeTop } = useOverlay();
  const top = entries.at(-1);

  React.useEffect(() => {
    if (top === undefined) return () => {};
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      closeTop();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [top, closeTop]);

  if (top === undefined || typeof document === "undefined") return null;

  return createPortal(
    <dialog
      open
      aria-modal="true"
      aria-label={top.role.replaceAll("-", " ")}
      data-overlay-id={top.id}
      className={DIALOG_RESET_CLASS}
      style={{ zIndex: overlayZ("modal", entries.length - 1) }}
    >
      {top.content}
    </dialog>,
    overlayHost(),
  );
}
