"use client";

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import { overlayHost, overlayZ } from "@/components/ui/overlay-layer";

const Toaster = ({ theme = "system", ...props }: ToasterProps) => {
  const cssVars: CSSProperties & Record<`--${string}`, string> = {
    "--border-radius": "var(--radius-overlay)",
    zIndex: overlayZ("toast"),
  };

  return createPortal(
    <Sonner
      theme={theme}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-icon" />,
        info: <InfoIcon className="size-icon" />,
        warning: <TriangleAlertIcon className="size-icon" />,
        error: <OctagonXIcon className="size-icon" />,
        loading: <Loader2Icon className="size-icon animate-spin" />,
      }}
      style={cssVars}
      {...props}
    />,
    overlayHost(),
  );
};

export { Toaster };
