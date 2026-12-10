import { memo, useRef, useState, useCallback, useEffect, useMemo, type CSSProperties } from "react";
import { GripHorizontal } from "lucide-react";
import type { LayoutItem, ResizeHandleAxis } from "@/core/grid/types";
import { GRID_GUTTER_CSS, GRID_ROW_PITCH_CSS } from "@/core/grid/constants";
import { cellWidth, GRID_GUTTER_FRACTION } from "@/core/grid/collision";
import { useResizeGesture, type ResizeFrame } from "../hooks/use-resize-gesture";
import { keyResizeFrame } from "../lib/resize-geometry";
import { CornerHandles } from "./corner-handles";

interface ResizableWrapperProps {
  id: string;
  children: React.ReactNode;
  item: LayoutItem;
  containerWidth: number;
  minW: number;
  minH: number;
  maxW: number;
  maxH: number;
  minX?: number;
  minY?: number;
  onResizeCommit: (id: string, x: number, y: number, w: number, h: number) => void;
  onRepositionStart?: (id: string, e: React.PointerEvent<HTMLElement>) => void;
  isDragged?: boolean;
  className?: string;
}

interface FrameCss {
  readonly left: string;
  readonly top: string;
  readonly width: string;
  readonly height: string;
}

function isCornerAxis(axis: ResizeHandleAxis): boolean {
  return axis === "nw" || axis === "ne" || axis === "sw" || axis === "se";
}

function dragMarker(axis: ResizeHandleAxis, active: ResizeHandleAxis | null): "" | undefined {
  return active === axis ? "" : undefined;
}

const EDGE_PILL =
  "pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent transition-colors duration-(--dur-fast) group-hover:bg-(--control-hover-bg) group-data-[resizing]:bg-(--option-card-active-bg)";

function frameCss({ x, y, w, h }: ResizeFrame): FrameCss {
  const cw = cellWidth();
  const cellStep = cw + GRID_GUTTER_FRACTION;
  return {
    left: `${x * cellStep * 100}%`,
    top: `calc(${y} * ${GRID_ROW_PITCH_CSS})`,
    width: `${(w * cw + (w - 1) * GRID_GUTTER_FRACTION) * 100}%`,
    height: `calc(${h} * var(--grid-row-height) + ${h - 1} * ${GRID_GUTTER_CSS})`,
  };
}

function writeFrame(el: HTMLElement, frame: ResizeFrame): void {
  const css = frameCss(frame);
  el.style.left = css.left;
  el.style.top = css.top;
  el.style.width = css.width;
  el.style.height = css.height;
}

export const ResizableWrapper = memo(function ResizableWrapper({
  id,
  children,
  item,
  containerWidth,
  minW,
  minH,
  maxW,
  maxH,
  minX = 0,
  minY = 0,
  onResizeCommit,
  onRepositionStart,
  isDragged = false,
  className = "",
}: ResizableWrapperProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);

  const applyFrame = useCallback((frame: ResizeFrame) => {
    const el = wrapperRef.current;
    if (el !== null) writeFrame(el, frame);
  }, []);

  const {
    isResizing,
    activeCorner,
    handlePointerDown,
    handlePanelMouseMove,
    handlePanelMouseLeave: onGestureLeave,
  } = useResizeGesture({
    id,
    item,
    containerWidth,
    minW,
    minH,
    maxW,
    maxH,
    minX,
    minY,
    isDragged,
    applyFrame,
    onResizeCommit,
  });

  const style = useMemo<CSSProperties>(
    () => ({
      ...frameCss({ x: item.x, y: item.y, w: item.w, h: item.h }),
      transition:
        isResizing || isDragged ? "none" : "box-shadow var(--dur-fast) var(--ease-in-out)",
    }),
    [item.x, item.y, item.w, item.h, isResizing, isDragged],
  );

  const handlePanelMouseLeave = useCallback(() => {
    onGestureLeave();
    setIsHovered(false);
  }, [onGestureLeave]);

  useEffect(() => {
    const root = document.documentElement;
    if (!isDragged) return () => {};
    const previous = root.style.cursor;
    root.style.cursor = "grabbing";
    return () => {
      root.style.cursor = previous;
    };
  }, [isDragged]);

  const handleKeyResize = useCallback(
    (axis: ResizeHandleAxis) => (e: React.KeyboardEvent<HTMLDivElement>) => {
      const next = keyResizeFrame(axis, item, e.key, { minW, minH, maxW, maxH, minX, minY });
      if (next === null) return;
      e.preventDefault();
      applyFrame(next);
      onResizeCommit(id, next.x, next.y, next.w, next.h);
    },
    [id, item, minW, minH, maxW, maxH, minX, minY, applyFrame, onResizeCommit],
  );

  const isActive = isResizing || isDragged || isHovered;
  const resizingAxis = isResizing ? activeCorner : null;

  return (
    <div
      ref={wrapperRef}
      className={`group absolute panel-contain rounded-panel bg-transparent overflow-hidden ${
        isResizing || isDragged ? "select-none shadow-(--shadow-e3) z-50" : ""
      } ${isDragged ? "pointer-events-none" : ""} ${isDragged ? "opacity-30" : "opacity-100"} ${className}`}
      style={style}
      onPointerMove={handlePanelMouseMove}
      onMouseEnter={() => {
        setIsHovered(true);
      }}
      onMouseLeave={handlePanelMouseLeave}
    >
      <div className="grid h-full min-h-0 w-full min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] overflow-x-hidden overflow-y-auto rounded-panel *:min-h-0 *:min-w-0">
        {children}
      </div>

      <button
        type="button"
        aria-label="Drag to move panel"
        onPointerDown={(e) => onRepositionStart?.(id, e)}
        className={`absolute top-2 left-1/2 -translate-x-1/2 z-20 flex items-center justify-center w-8 h-5 cursor-grab active:cursor-grabbing transition-[opacity,background-color] duration-(--dur-fast) rounded-control touch-none after:absolute after:inset-x-[-8px] after:top-[2px] after:bottom-[-8px] group-has-[.wallet-empty]:hidden ${
          isActive && !isResizing ? "opacity-60" : "opacity-0"
        } hover:opacity-80 hover:bg-foreground/5`}
      >
        <GripHorizontal className="size-icon text-muted-foreground" />
      </button>

      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize panel from the top edge"
        aria-valuenow={item.h}
        aria-valuemin={minH}
        aria-valuemax={maxH}
        tabIndex={0}
        className="group absolute top-0 left-2.5 right-2.5 h-2.5 cursor-ns-resize z-10 touch-none focus-ring after:absolute after:-inset-2"
        data-resizing={dragMarker("n", resizingAxis)}
        onPointerDown={handlePointerDown("n")}
        onKeyDown={handleKeyResize("n")}
      >
        <span className={`${EDGE_PILL} h-[3px] w-8`} />
      </div>
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize panel from the bottom edge"
        aria-valuenow={item.h}
        aria-valuemin={minH}
        aria-valuemax={maxH}
        tabIndex={0}
        className="group absolute bottom-0 left-2.5 right-2.5 h-2.5 cursor-ns-resize z-10 touch-none focus-ring after:absolute after:-inset-2"
        data-resizing={dragMarker("s", resizingAxis)}
        onPointerDown={handlePointerDown("s")}
        onKeyDown={handleKeyResize("s")}
      >
        <span className={`${EDGE_PILL} h-[3px] w-8`} />
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize panel from the left edge"
        aria-valuenow={item.w}
        aria-valuemin={minW}
        aria-valuemax={maxW}
        tabIndex={0}
        className="group absolute left-0 top-3 bottom-3 w-2.5 cursor-ew-resize z-10 touch-none focus-ring after:absolute after:-inset-2"
        data-resizing={dragMarker("w", resizingAxis)}
        onPointerDown={handlePointerDown("w")}
        onKeyDown={handleKeyResize("w")}
      >
        <span className={`${EDGE_PILL} h-8 w-[3px]`} />
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize panel from the right edge"
        aria-valuenow={item.w}
        aria-valuemin={minW}
        aria-valuemax={maxW}
        tabIndex={0}
        className="group absolute right-0 top-3 bottom-3 w-2.5 cursor-ew-resize z-10 touch-none focus-ring after:absolute after:-inset-2"
        data-resizing={dragMarker("e", resizingAxis)}
        onPointerDown={handlePointerDown("e")}
        onKeyDown={handleKeyResize("e")}
      >
        <span className={`${EDGE_PILL} h-8 w-[3px]`} />
      </div>

      {activeCorner !== null && isCornerAxis(activeCorner) && (
        <CornerHandles
          activeCorner={activeCorner}
          isResizing={isResizing}
          onPointerDown={handlePointerDown}
        />
      )}
    </div>
  );
});

ResizableWrapper.displayName = "ResizableWrapper";
