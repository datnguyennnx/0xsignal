import type { ReactNode, RefObject } from "react";
import { createPortal } from "react-dom";
import { Surface } from "@/components/surface/surface";

interface ChartPanelProps {
  panelRef: RefObject<HTMLDivElement | null>;
  isFullscreen: boolean;
  isFallbackFullscreen: boolean;
  children: ReactNode;
}

export function ChartPanel({
  panelRef,
  isFullscreen,
  isFallbackFullscreen,
  children,
}: ChartPanelProps) {
  const panel = (
    <div
      ref={panelRef}
      {...(isFallbackFullscreen
        ? { role: "dialog", "aria-modal": true, "aria-label": "Chart fullscreen" }
        : {})}
      className={
        isFallbackFullscreen
          ? "fixed inset-0 isolate z-(--z-overlay) flex flex-col overflow-hidden"
          : "chart-panel relative isolate panel-contain flex flex-1 h-full flex-col"
      }
    >
      <Surface
        tier={isFullscreen ? "solid" : "content"}
        {...(isFullscreen ? { material: "solid" as const } : {})}
        radius="panel"
        className={
          isFallbackFullscreen
            ? "flex h-full w-full flex-col rounded-none"
            : isFullscreen
              ? "flex flex-1 min-h-0 flex-col"
              : "flex flex-1 min-h-0 flex-col p-panel"
        }
      >
        <div
          className={
            isFallbackFullscreen
              ? "w-full h-full max-w-8xl mx-auto flex flex-col"
              : "flex-1 flex flex-col gap-2"
          }
        >
          {children}
        </div>
      </Surface>
    </div>
  );

  // A fixed overlay inside a `contain` ancestor is clipped to that ancestor; body is the
  // only parent without one, so the fallback workspace is portalled out.
  return isFallbackFullscreen ? createPortal(panel, document.body) : panel;
}
