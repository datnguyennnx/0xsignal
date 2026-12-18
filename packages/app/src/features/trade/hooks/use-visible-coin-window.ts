import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
  type UIEvent,
} from "react";
import { computeWindow, type MarketWindow } from "../lib/market-window";
import { defaultRowHeightPx, PANEL_LIST_ROW_COUNT } from "../lib/overlay-position";
import { type VisibleCoinRows, visibleCoinsOf } from "../lib/visible-coins";

const VISIBLE_COIN_OVERSCAN = 8;

/** The scroller is capped at this many fixed-height rows, so it needs no DOM measurement. */
export function viewportHeightForRows(rowHeight: number): number {
  return PANEL_LIST_ROW_COUNT * rowHeight;
}

interface ScrollOffsetEvent {
  readonly currentTarget: { readonly scrollTop: number };
}

interface VisibleCoinWindow {
  readonly range: MarketWindow;
  readonly visibleCoins: readonly string[];
}

interface VisibleCoinWindowInput {
  readonly scrollTop: number;
  readonly viewportHeight: number;
  readonly rowHeight: number;
}

export function scrollOffsetOf(event: ScrollOffsetEvent): number {
  return event.currentTarget.scrollTop;
}

export function computeVisibleCoinWindow(
  rows: VisibleCoinRows,
  input: VisibleCoinWindowInput,
): VisibleCoinWindow {
  const range = computeWindow({
    scrollTop: input.scrollTop,
    viewportHeight: input.viewportHeight,
    rowHeight: input.rowHeight,
    total: rows.length,
    overscan: VISIBLE_COIN_OVERSCAN,
  });
  return { range, visibleCoins: visibleCoinsOf(rows, range) };
}

interface VisibleCoinWindowResult extends VisibleCoinWindow {
  readonly scrollTop: number;
  readonly onScroll: (event: UIEvent<HTMLDivElement>) => void;
  readonly scrollRef: RefObject<HTMLDivElement | null>;
  readonly rowHeight: number;
  readonly resetScroll: () => void;
}

export function useVisibleCoinWindow(rows: VisibleCoinRows): VisibleCoinWindowResult {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [rowHeight] = useState(defaultRowHeightPx);

  // Scroll fires faster than the list can paint: keep only the newest offset and
  // commit it once per frame, so a scroll gesture costs at most one render a frame.
  const pendingScrollTopRef = useRef<number | null>(null);
  const scrollFrameRef = useRef(0);

  const commitScrollTop = useCallback(() => {
    scrollFrameRef.current = 0;
    const next = pendingScrollTopRef.current;
    pendingScrollTopRef.current = null;
    if (next !== null) setScrollTop(next);
  }, []);

  const cancelScrollFrame = useCallback(() => {
    if (scrollFrameRef.current === 0) return;
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(scrollFrameRef.current);
    scrollFrameRef.current = 0;
  }, []);

  const onScroll = useCallback(
    (event: UIEvent<HTMLDivElement>) => {
      pendingScrollTopRef.current = scrollOffsetOf(event);
      if (scrollFrameRef.current !== 0) return;
      if (typeof requestAnimationFrame !== "function") {
        commitScrollTop();
        return;
      }
      scrollFrameRef.current = requestAnimationFrame(commitScrollTop);
    },
    [commitScrollTop],
  );

  const resetScroll = useCallback(() => {
    pendingScrollTopRef.current = null;
    cancelScrollFrame();
    setScrollTop(0);
  }, [cancelScrollFrame]);

  useEffect(() => cancelScrollFrame, [cancelScrollFrame]);

  const viewportHeight = viewportHeightForRows(rowHeight);
  const { range, visibleCoins } = useMemo(
    () => computeVisibleCoinWindow(rows, { scrollTop, viewportHeight, rowHeight }),
    [rows, scrollTop, viewportHeight, rowHeight],
  );

  return {
    scrollTop,
    onScroll,
    scrollRef,
    rowHeight,
    resetScroll,
    visibleCoins,
    range,
  };
}
