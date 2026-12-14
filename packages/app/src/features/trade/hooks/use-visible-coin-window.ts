import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
  type UIEvent,
} from "react";
import { computeWindow, type MarketWindow } from "../lib/market-window";
import { defaultRowHeightPx } from "../lib/overlay-position";
import { type VisibleCoinRows, visibleCoinsOf } from "../lib/visible-coins";

const VISIBLE_COIN_OVERSCAN = 8;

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
  readonly firstRowRef: RefObject<HTMLButtonElement | null>;
  readonly rowHeight: number;
  readonly resetScroll: () => void;
}

export function useVisibleCoinWindow(rows: VisibleCoinRows): VisibleCoinWindowResult {
  const scrollRef = useRef<HTMLDivElement>(null);
  const firstRowRef = useRef<HTMLButtonElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [rowHeight, setRowHeight] = useState(defaultRowHeightPx);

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

  // The observer only measures two elements; neither is replaced by a re-sorted
  // row array. Keying it on the first row's key re-binds when the list identity
  // changes without re-creating the observer on every scroll or data tick.
  const firstRowKey = rows.at(0)?.key ?? null;

  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (element === null) return () => {};

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === element) {
          setViewportHeight(element.clientHeight);
          continue;
        }
        if (!(entry.target instanceof HTMLElement)) continue;
        const measured = entry.target.offsetHeight;
        if (measured > 0) setRowHeight(measured);
      }
    });

    observer.observe(element);
    const firstRow = firstRowKey === null ? null : firstRowRef.current;
    if (firstRow !== null) observer.observe(firstRow);
    return () => {
      observer.disconnect();
    };
  }, [firstRowKey]);

  const { range, visibleCoins } = useMemo(
    () => computeVisibleCoinWindow(rows, { scrollTop, viewportHeight, rowHeight }),
    [rows, scrollTop, viewportHeight, rowHeight],
  );

  return {
    scrollTop,
    onScroll,
    scrollRef,
    firstRowRef,
    rowHeight,
    resetScroll,
    visibleCoins,
    range,
  };
}
