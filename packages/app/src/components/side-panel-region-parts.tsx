import * as React from "react";
import { X } from "lucide-react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import { MobileSheet } from "@/components/ui/sheet";
import { ScrollEdge } from "@/components/surface/scroll-edge";
import { Surface } from "@/components/surface/surface";

import type { PanelComponentProps, PanelHeader } from "@/components/side-panel-types";

const CLOSE_CONTROL_CLASS =
  "hit-area focus-ring press flex size-(--icon-btn) shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-(--control-hover-bg) hover:text-foreground";

interface PanelBodyProps {
  Comp: React.ComponentType<PanelComponentProps>;
  id: string;
  title: React.ReactNode;
  header: PanelHeader | null;
  onClose: (() => void) | null;
}

function PanelBody({ Comp, id, title, header, onClose }: PanelBodyProps) {
  return (
    <>
      <div className="flex shrink-0 items-center gap-inline px-(--panel-pad) pt-(--panel-pad)">
        <h2 className="flex min-w-0 flex-1 items-center gap-inline type-title font-semibold">
          <span className="truncate">{header?.title ?? title}</span>
          {header?.meta !== undefined && (
            <Badge variant="secondary" className="font-normal tabular-nums">
              {header.meta}
            </Badge>
          )}
        </h2>
        {onClose !== null && (
          <button
            type="button"
            aria-label="Close panel"
            data-side-panel-close=""
            onClick={onClose}
            className={CLOSE_CONTROL_CLASS}
          >
            <X aria-hidden="true" className="size-icon" />
          </button>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-(--panel-pad)">
        <ScrollEdge />
        <Comp key={id} id={id} />
      </div>
    </>
  );
}

interface SidePanelSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  Comp: React.ComponentType<PanelComponentProps>;
  id: string;
  title: React.ReactNode;
  meta: string | undefined;
  className: string | undefined;
}

export function SidePanelSheet({
  open,
  onOpenChange,
  Comp,
  id,
  title,
  meta,
  className,
}: SidePanelSheetProps) {
  return (
    <MobileSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={meta}
      {...(className === undefined ? {} : { className })}
    >
      <Comp key={id} id={id} />
    </MobileSheet>
  );
}

interface SidePanelScrimProps {
  open: boolean;
  present: boolean;
  onClose: () => void;
}

export function SidePanelScrim({ open, present, onClose }: SidePanelScrimProps) {
  if (!present) return null;

  return (
    <button
      type="button"
      aria-hidden="true"
      tabIndex={-1}
      onClick={onClose}
      data-slot="side-panel-scrim"
      className={cn(
        "scrim fixed inset-0 z-(--z-chrome) cursor-default transition-opacity duration-[200ms] ease-out md:hidden",
        open ? "opacity-100" : "pointer-events-none opacity-0",
      )}
    />
  );
}

interface SidePanelSurfaceProps {
  isSheet: boolean;
  modal: boolean;
  label: string;
  className: string | undefined;
  Comp: React.ComponentType<PanelComponentProps>;
  id: string;
  title: React.ReactNode;
  header: PanelHeader | null;
  /** Desktop X close; mobile surfaces dismiss through scrim, handle and Escape instead. */
  onClose: () => void;
}

export function SidePanelSurface({
  isSheet,
  modal,
  label,
  className,
  Comp,
  id,
  title,
  header,
  onClose,
}: SidePanelSurfaceProps) {
  const surfaceClassName = cn(
    "flex min-h-0 flex-col overflow-hidden",
    isSheet ? "h-auto max-h-[85dvh] w-full" : "h-full w-(--sidebar-w) min-w-(--sidebar-min-w)",
    className,
  );
  const commonProps = {
    as: "aside",
    role: modal ? "dialog" : "complementary",
    "aria-modal": modal ? true : undefined,
    "aria-label": label,
    className: surfaceClassName,
  } as const;

  return (
    <Surface surfaceRole={isSheet ? "overlay" : "pane"} solid={isSheet} {...commonProps}>
      <PanelBody
        Comp={Comp}
        id={id}
        title={title}
        header={header}
        onClose={isSheet ? null : onClose}
      />
    </Surface>
  );
}
