import {
  useRef,
  useState,
  useCallback,
  useEffect,
  useLayoutEffect,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { LayoutItem, ResizeFrame, ResizeHandleAxis, ResizeLimits } from "@/core/grid/types";
import { computeResizeFrame } from "../utils/resize-math";
import { cellWidth, snapToGridUnits } from "@/core/grid/collision";
import { readRowPitchPx } from "../utils/row-pitch";
import { RESIZE_ROW_CEILING } from "@/core/grid/constants";
import { effectiveDelta, findScrollParent, resolveAutoScrollVelocity } from "./resize-auto-scroll";

export type { ResizeFrame };

/**
 * Corner grab box edge in px, and the size the corner wrapper is rendered at, so the
 * bracket is visible exactly where it can be grabbed. A radial proximity showed a
 * bracket the pointer could not grab.
 */
export const CORNER_HIT_BOX_PX = 24;

/**
 * Hover-detection box for a corner: the rendered box plus the 8px the pseudo-element
 * adds, minus the 8px the panel's overflow clip removes at the outer corner. Detection
 * must equal the region that actually receives pointerdown, or the bracket is a lie.
 */
const CORNER_GRAB_BOX_PX = 32;

const CURSOR_BY_AXIS: Record<ResizeHandleAxis, string> = {
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
  nw: "nwse-resize",
  se: "nwse-resize",
};

/** Everything a gesture needs, snapshotted at pointerdown so listeners never read props. */
interface GestureState {
  id: string;
  axis: ResizeHandleAxis;
  pointerId: number;
  captureEl: HTMLElement;
  startX: number;
  startY: number;
  startScrollTop: number;
  scrollParent: HTMLElement | null;
  containerWidth: number;
  rowPitch: number;
  committed: ResizeFrame;
  limits: ResizeLimits;
  frame: ResizeFrame;
}

interface UseResizeGestureOptions {
  id: string;
  item: LayoutItem;
  containerWidth: number;
  minW: number;
  minH: number;
  maxW: number;
  maxH: number;
  minX: number;
  minY: number;
  isDragged: boolean;
  /** Imperative geometry writer; the committed frame goes through the same path. */
  applyFrame: (frame: ResizeFrame) => void;
  onResizeCommit: (id: string, x: number, y: number, w: number, h: number) => void;
}

interface UseResizeGestureReturn {
  isResizing: boolean;
  activeCorner: ResizeHandleAxis | null;
  handlePointerDown: (axis: ResizeHandleAxis) => (e: ReactPointerEvent<HTMLDivElement>) => void;
  handlePanelMouseMove: (e: React.MouseEvent) => void;
  handlePanelMouseLeave: () => void;
}

function sameFrame(a: ResizeFrame, b: ResizeFrame): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

/** Distance from a point to a grab box; 0 means the point is inside it. */
function distanceToBox(px: number, py: number, boxX: number, boxY: number, size: number): number {
  const dx = Math.max(boxX - px, 0, px - (boxX + size));
  const dy = Math.max(boxY - py, 0, py - (boxY + size));
  return Math.hypot(dx, dy);
}

function computeFrame(gesture: GestureState, clientX: number, clientY: number): ResizeFrame {
  const scrollTop = gesture.scrollParent === null ? 0 : gesture.scrollParent.scrollTop;
  const snappedDx = snapToGridUnits(
    (clientX - gesture.startX) / gesture.containerWidth,
    cellWidth(),
  );
  const snappedDy = effectiveDelta(
    clientY,
    gesture.startY,
    scrollTop,
    gesture.startScrollTop,
    gesture.rowPitch,
  );

  return computeResizeFrame(gesture.axis, gesture.committed, snappedDx, snappedDy, gesture.limits);
}

/**
 * Page-level cursor/selection lock. Counted, because two pointers can resize two
 * panels at once and the first release must not clear the other's cursor.
 */
let activeGestures = 0;

function lockPageInteraction(axis: ResizeHandleAxis): void {
  activeGestures += 1;
  document.documentElement.style.cursor = CURSOR_BY_AXIS[axis];
  document.body.style.userSelect = "none";
}

function unlockPageInteraction(): void {
  activeGestures = Math.max(0, activeGestures - 1);
  if (activeGestures > 0) return;
  document.documentElement.style.cursor = "";
  document.body.style.userSelect = "";
}

export function useResizeGesture({
  id,
  item,
  containerWidth,
  minW,
  minH,
  maxW,
  minX,
  minY,
  isDragged,
  applyFrame,
  onResizeCommit,
}: UseResizeGestureOptions): UseResizeGestureReturn {
  const gestureRef = useRef<GestureState | null>(null);

  // Latest pointer position and the frame that will be painted in the same tick.
  const pendingMoveRef = useRef<{ clientX: number; clientY: number } | null>(null);
  const moveFrameRef = useRef(0);

  const pendingHoverRef = useRef<{ el: Element; clientX: number; clientY: number } | null>(null);
  const hoverFrameRef = useRef(0);
  const activeCornerRef = useRef<ResizeHandleAxis | null>(null);

  const autoScrollFrameRef = useRef(0);
  const lastPointerRef = useRef<{ clientX: number; clientY: number } | null>(null);

  // Callbacks are read through refs so the window listeners never go stale.
  const applyFrameRef = useRef(applyFrame);
  const commitRef = useRef(onResizeCommit);

  const [isResizing, setIsResizing] = useState(false);
  const [activeCorner, setActiveCorner] = useState<ResizeHandleAxis | null>(null);

  useEffect(() => {
    applyFrameRef.current = applyFrame;
    commitRef.current = onResizeCommit;
  });

  const flushMove = useCallback(() => {
    moveFrameRef.current = 0;
    const pending = pendingMoveRef.current;
    pendingMoveRef.current = null;
    const gesture = gestureRef.current;
    if (pending === null || gesture === null) return;

    const frame = computeFrame(gesture, pending.clientX, pending.clientY);
    if (sameFrame(frame, gesture.frame)) return;
    gesture.frame = frame;
    applyFrameRef.current(frame);
  }, []);

  const tickAutoScroll = useCallback(
    function tick() {
      autoScrollFrameRef.current = 0;
      const gesture = gestureRef.current;
      const pointer = lastPointerRef.current;
      if (gesture === null || pointer === null || gesture.scrollParent === null) return;

      const scrollParent = gesture.scrollParent;
      const rect = scrollParent.getBoundingClientRect();
      const velocity = resolveAutoScrollVelocity(pointer.clientY, rect.top, rect.bottom);
      if (velocity === 0) return;

      const previous = scrollParent.scrollTop;
      scrollParent.scrollTop = previous + velocity;
      if (scrollParent.scrollTop === previous) return;

      pendingMoveRef.current = { clientX: pointer.clientX, clientY: pointer.clientY };
      if (moveFrameRef.current === 0) moveFrameRef.current = requestAnimationFrame(flushMove);
      autoScrollFrameRef.current = requestAnimationFrame(tick);
    },
    [flushMove],
  );

  /**
   * The one terminal path. `commit` false restores the frame the gesture started
   * from, so a cancelled gesture can never leave the panel at a half-dragged size.
   */
  const endGesture = useCallback((commit: boolean, clientX?: number, clientY?: number) => {
    const gesture = gestureRef.current;
    if (gesture === null) return;
    gestureRef.current = null;

    if (moveFrameRef.current !== 0) {
      cancelAnimationFrame(moveFrameRef.current);
      moveFrameRef.current = 0;
    }
    if (autoScrollFrameRef.current !== 0) {
      cancelAnimationFrame(autoScrollFrameRef.current);
      autoScrollFrameRef.current = 0;
    }
    pendingMoveRef.current = null;
    lastPointerRef.current = null;

    if (gesture.captureEl.hasPointerCapture(gesture.pointerId)) {
      gesture.captureEl.releasePointerCapture(gesture.pointerId);
    }
    unlockPageInteraction();

    const final =
      commit && clientX !== undefined && clientY !== undefined
        ? computeFrame(gesture, clientX, clientY)
        : commit
          ? gesture.frame
          : gesture.committed;

    // Paint the committed frame before React can render it: the ghost and the
    // stored layout are the same numbers, so release never snaps.
    applyFrameRef.current(final);

    activeCornerRef.current = null;
    setActiveCorner(null);
    setIsResizing(false);

    if (!sameFrame(final, gesture.committed)) {
      commitRef.current(gesture.id, final.x, final.y, final.w, final.h);
    }
  }, []);

  /**
   * A gesture owns its window listeners for exactly as long as it is active: this
   * effect registers them and its teardown removes that same registration. Layout
   * phase so attachment lands in the pointerdown flush, before the next pointermove.
   */
  useLayoutEffect(() => {
    if (!isResizing) return void 0;

    const onPointerMove = (e: PointerEvent) => {
      const gesture = gestureRef.current;
      if (gesture === null || e.pointerId !== gesture.pointerId) return;
      if (e.cancelable) e.preventDefault();
      lastPointerRef.current = { clientX: e.clientX, clientY: e.clientY };
      pendingMoveRef.current = { clientX: e.clientX, clientY: e.clientY };
      if (autoScrollFrameRef.current === 0) {
        autoScrollFrameRef.current = requestAnimationFrame(tickAutoScroll);
      }
      if (moveFrameRef.current !== 0) return;
      moveFrameRef.current = requestAnimationFrame(flushMove);
    };

    const onPointerUp = (e: PointerEvent) => {
      const gesture = gestureRef.current;
      if (gesture === null || e.pointerId !== gesture.pointerId) return;
      endGesture(true, e.clientX, e.clientY);
    };

    const onPointerCancel = (e: PointerEvent) => {
      const gesture = gestureRef.current;
      if (gesture === null || e.pointerId !== gesture.pointerId) return;
      endGesture(false);
    };

    const onLostPointerCapture = (e: PointerEvent) => {
      const gesture = gestureRef.current;
      if (gesture === null || e.pointerId !== gesture.pointerId) return;
      endGesture(true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || gestureRef.current === null) return;
      e.preventDefault();
      endGesture(false);
    };

    const onWindowBlur = () => {
      endGesture(true);
    };

    const onContextMenu = (e: Event) => {
      if (gestureRef.current === null) return;
      e.preventDefault();
      endGesture(false);
    };

    // Capture phase: a handler inside the panel tree that stops propagation can
    // never strand the gesture without a terminal event.
    const moveOptions = { passive: false, capture: true };
    window.addEventListener("pointermove", onPointerMove, moveOptions);
    window.addEventListener("pointerup", onPointerUp, true);
    window.addEventListener("pointercancel", onPointerCancel, true);
    window.addEventListener("lostpointercapture", onLostPointerCapture, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("blur", onWindowBlur);
    window.addEventListener("contextmenu", onContextMenu, true);

    return () => {
      window.removeEventListener("pointermove", onPointerMove, moveOptions);
      window.removeEventListener("pointerup", onPointerUp, true);
      window.removeEventListener("pointercancel", onPointerCancel, true);
      window.removeEventListener("lostpointercapture", onLostPointerCapture, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("blur", onWindowBlur);
      window.removeEventListener("contextmenu", onContextMenu, true);
      if (autoScrollFrameRef.current !== 0) {
        cancelAnimationFrame(autoScrollFrameRef.current);
        autoScrollFrameRef.current = 0;
      }
      lastPointerRef.current = null;
    };
  }, [isResizing, endGesture, flushMove, tickAutoScroll]);

  const handlePointerDown = useCallback(
    (axis: ResizeHandleAxis) => (e: ReactPointerEvent<HTMLDivElement>) => {
      if (gestureRef.current !== null) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      const handleEl = e.currentTarget;
      const gridEl =
        handleEl.closest<HTMLElement>('[style*="--grid-row-height"]') ??
        handleEl.parentElement?.parentElement ??
        null;
      if (gridEl === null) return;

      const measured = gridEl.getBoundingClientRect().width;
      const width = measured > 0 ? measured : containerWidth;
      if (width <= 0) return;

      e.preventDefault();
      e.stopPropagation();

      // Capture on the handler element itself, never on e.target: the target can
      // be a nested SVG that disappears and takes the capture with it.
      handleEl.setPointerCapture(e.pointerId);

      const committed: ResizeFrame = { x: item.x, y: item.y, w: item.w, h: item.h };
      const scrollParent = findScrollParent(gridEl);

      gestureRef.current = {
        id,
        axis,
        pointerId: e.pointerId,
        captureEl: handleEl,
        startX: e.clientX,
        startY: e.clientY,
        startScrollTop: scrollParent === null ? 0 : scrollParent.scrollTop,
        scrollParent,
        containerWidth: width,
        rowPitch: Math.max(1, readRowPitchPx(gridEl)),
        committed,
        limits: {
          minW,
          minH,
          minX,
          maxX: committed.x + maxW,
          minY,
          maxRows: RESIZE_ROW_CEILING,
        },
        frame: committed,
      };

      activeCornerRef.current = axis;
      setActiveCorner(axis);
      setIsResizing(true);
      lockPageInteraction(axis);
    },
    [id, item.x, item.y, item.w, item.h, minW, minH, maxW, minX, minY, containerWidth],
  );

  const applyHover = useCallback(() => {
    hoverFrameRef.current = 0;
    const pending = pendingHoverRef.current;
    pendingHoverRef.current = null;
    if (pending === null || gestureRef.current !== null) return;

    const rect = pending.el.getBoundingClientRect();
    const { clientLeft, clientTop, clientWidth, clientHeight } = pending.el;
    // Absolute handles are placed against the padding box, so the hover box is measured
    // there too; the border must not offset the visible bracket from the hit test.
    const mx = pending.clientX - rect.left - clientLeft;
    const my = pending.clientY - rect.top - clientTop;
    const rw = clientWidth;
    const rh = clientHeight;

    // Clamped to the panel half-extent so two boxes can never meet across the middle
    // of a small panel and swallow the edge strips.
    const box = Math.min(CORNER_GRAB_BOX_PX, rw / 2, rh / 2);

    const corners: { axis: ResizeHandleAxis; bx: number; by: number }[] = [
      { axis: "nw", bx: 0, by: 0 },
      { axis: "ne", bx: rw - box, by: 0 },
      { axis: "sw", bx: 0, by: rh - box },
      { axis: "se", bx: rw - box, by: rh - box },
    ];

    let closest: ResizeHandleAxis | null = null;
    let minDist = Number.POSITIVE_INFINITY;

    for (const { axis, bx, by } of corners) {
      const dist = distanceToBox(mx, my, bx, by, box);
      if (dist < minDist) {
        minDist = dist;
        closest = axis;
      }
    }

    // Outside every grab box nothing is shown: the visible bracket is the hit area.
    if (minDist > 0) closest = null;

    if (closest === activeCornerRef.current) return;
    activeCornerRef.current = closest;
    setActiveCorner(closest);
  }, []);

  const handlePanelMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (gestureRef.current !== null || isDragged) return;
      if (!(e.currentTarget instanceof Element)) return;

      pendingHoverRef.current = {
        el: e.currentTarget,
        clientX: e.clientX,
        clientY: e.clientY,
      };
      if (hoverFrameRef.current !== 0) return;
      hoverFrameRef.current = requestAnimationFrame(applyHover);
    },
    [isDragged, applyHover],
  );

  const handlePanelMouseLeave = useCallback(() => {
    if (hoverFrameRef.current !== 0) {
      cancelAnimationFrame(hoverFrameRef.current);
      hoverFrameRef.current = 0;
    }
    pendingHoverRef.current = null;

    if (gestureRef.current !== null) return;
    if (activeCornerRef.current !== null) {
      activeCornerRef.current = null;
      setActiveCorner(null);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (moveFrameRef.current !== 0) cancelAnimationFrame(moveFrameRef.current);
      if (hoverFrameRef.current !== 0) cancelAnimationFrame(hoverFrameRef.current);
      if (autoScrollFrameRef.current !== 0) cancelAnimationFrame(autoScrollFrameRef.current);
      moveFrameRef.current = 0;
      hoverFrameRef.current = 0;
      autoScrollFrameRef.current = 0;
      pendingMoveRef.current = null;
      pendingHoverRef.current = null;
      lastPointerRef.current = null;
      // Only a gesture that actually locked the page may unlock it.
      if (gestureRef.current !== null) unlockPageInteraction();
      gestureRef.current = null;
    };
  }, []);

  return {
    isResizing,
    activeCorner,
    handlePointerDown,
    handlePanelMouseMove,
    handlePanelMouseLeave,
  };
}
