import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type JSX,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import { getRootFontSizePx, subscribeRootFontSize } from "@/core/utils/rem";
import { observeResize } from "@/lib/resize-observer";

import {
  MIN_CHART_PERCENT,
  clampPercent,
  effectiveMaxPercent,
  stepRenderedPercent,
} from "./whale-coin-split-logic";

const DEFAULT_CHART_PERCENT = 70;
const KEYBOARD_STEP_PERCENT = 2;
/** The history rail's floor; the split math and the chart cap read one value. */
const RAIL_MIN_REM = 16;

interface RailMinStyle extends CSSProperties {
  "--whale-rail-min": string;
}

const RAIL_MIN_STYLE: RailMinStyle = { "--whale-rail-min": `${RAIL_MIN_REM}rem` };

function setSeparatorPercent(separator: Element, percent: number): void {
  const rounded = Math.round(percent);
  separator.setAttribute("aria-valuenow", String(rounded));
  separator.setAttribute("aria-valuetext", `${rounded}% chart width`);
}

interface WhaleCoinSplitProps {
  coin: string;
  chart: ReactNode;
  history: ReactNode;
}

interface SplitStyle extends CSSProperties {
  "--whale-chart-split": string;
}

function clampChartPercent(value: number, maxPercent: number): number {
  return clampPercent(value, MIN_CHART_PERCENT, maxPercent);
}

export function WhaleCoinSplit({ coin, chart, history }: WhaleCoinSplitProps): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartPaneRef = useRef<HTMLDivElement>(null);
  const separatorRef = useRef<HTMLDivElement>(null);
  const activePointerRef = useRef<number | null>(null);
  const livePercentRef = useRef<number | null>(null);
  const paintFrameRef = useRef<number | null>(null);
  const chartPercentRef = useRef(DEFAULT_CHART_PERCENT);
  const [chartPercent, setChartPercent] = useState(DEFAULT_CHART_PERCENT);

  const commitChartPercent = useCallback((value: number) => {
    chartPercentRef.current = value;
    setChartPercent(value);
  }, []);

  const writeSeparatorAria = useCallback((percent: number, maxPercent: number) => {
    const separator = separatorRef.current;
    if (separator === null) return;
    separator.setAttribute("aria-valuemax", String(Math.round(maxPercent)));
    setSeparatorPercent(separator, percent);
  }, []);

  const syncSeparatorAria = useCallback(
    (percent: number, widthPx?: number) => {
      const width = widthPx ?? containerRef.current?.getBoundingClientRect().width ?? 0;
      const maxPercent = effectiveMaxPercent(width, RAIL_MIN_REM * getRootFontSizePx());
      writeSeparatorAria(clampChartPercent(percent, maxPercent), maxPercent);
    },
    [writeSeparatorAria],
  );

  useEffect(() => {
    syncSeparatorAria(chartPercent);
  }, [chartPercent, syncSeparatorAria]);

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) return () => {};
    return observeResize(container, (entry) => {
      syncSeparatorAria(chartPercentRef.current, entry.contentRect.width);
    });
  }, [syncSeparatorAria]);

  useEffect(() => {
    return subscribeRootFontSize(() => {
      syncSeparatorAria(chartPercentRef.current);
    });
  }, [syncSeparatorAria]);

  useEffect(() => {
    return () => {
      if (paintFrameRef.current !== null) cancelAnimationFrame(paintFrameRef.current);
    };
  }, []);

  const paintLivePercent = useCallback((percent: number) => {
    chartPaneRef.current?.style.setProperty("--whale-chart-split", `${percent}%`);
    const separator = separatorRef.current;
    if (separator === null) return;
    setSeparatorPercent(separator, percent);
  }, []);

  const applyPointerPosition = useCallback(
    (clientX: number) => {
      const container = containerRef.current;
      if (container === null) return;
      const rect = container.getBoundingClientRect();
      if (rect.width === 0) return;
      livePercentRef.current = clampChartPercent(
        ((clientX - rect.left) / rect.width) * 100,
        effectiveMaxPercent(rect.width, RAIL_MIN_REM * getRootFontSizePx()),
      );
      if (paintFrameRef.current !== null) return;
      if (typeof requestAnimationFrame !== "function") {
        paintLivePercent(livePercentRef.current);
        return;
      }
      paintFrameRef.current = requestAnimationFrame(() => {
        paintFrameRef.current = null;
        const live = livePercentRef.current;
        if (live !== null) paintLivePercent(live);
      });
    },
    [paintLivePercent],
  );

  const handlePointerDown = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    activePointerRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
  }, []);

  const handlePointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (activePointerRef.current !== event.pointerId) return;
      applyPointerPosition(event.clientX);
    },
    [applyPointerPosition],
  );

  const handlePointerEnd = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (activePointerRef.current !== event.pointerId) return;
      activePointerRef.current = null;
      const live = livePercentRef.current;
      livePercentRef.current = null;
      if (paintFrameRef.current !== null) {
        cancelAnimationFrame(paintFrameRef.current);
        paintFrameRef.current = null;
      }
      if (live !== null) commitChartPercent(live);
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    },
    [commitChartPercent],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (direction === 0) return;
      event.preventDefault();
      const width = containerRef.current?.getBoundingClientRect().width ?? 0;
      const maxPercent = effectiveMaxPercent(width, RAIL_MIN_REM * getRootFontSizePx());
      const rendered = clampChartPercent(chartPercentRef.current, maxPercent);
      commitChartPercent(
        stepRenderedPercent(
          rendered,
          direction * KEYBOARD_STEP_PERCENT,
          MIN_CHART_PERCENT,
          maxPercent,
        ),
      );
    },
    [commitChartPercent],
  );

  // Basis carries the chosen share; the pane's max-width clamps it to the rail floor in CSS.
  const chartStyle: SplitStyle = { "--whale-chart-split": `${chartPercent}%` };

  return (
    <div ref={containerRef} className="@container flex min-h-0 flex-1 flex-col">
      <div
        className="relative flex min-h-0 flex-1 flex-col overflow-y-auto @min-[72rem]:flex-row @min-[72rem]:overflow-hidden"
        style={RAIL_MIN_STYLE}
      >
        <div
          ref={chartPaneRef}
          className="flex h-[clamp(18rem,50dvh,30rem)] w-full min-w-0 shrink-0 flex-col @min-[72rem]:h-full @min-[72rem]:basis-(--whale-chart-split) @min-[72rem]:max-w-[calc(100%_-_var(--whale-rail-min))]"
          style={chartStyle}
        >
          {chart}
        </div>

        {/* oxlint-disable jsx-a11y/prefer-tag-over-role -- No native resizable splitter exists; this focusable separator drives the pointer and keyboard resize gesture. */}
        <div
          ref={separatorRef}
          role="separator"
          aria-orientation="vertical"
          aria-label={`Resize ${coin} chart and history`}
          aria-valuemin={MIN_CHART_PERCENT}
          tabIndex={0}
          className="group relative z-10 -mx-1.5 hidden w-3 shrink-0 cursor-col-resize touch-none select-none focus-ring @min-[72rem]:block"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onLostPointerCapture={handlePointerEnd}
          onKeyDown={handleKeyDown}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 h-8 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground/15 transition-colors duration-(--dur-fast) group-hover:bg-foreground/30 group-focus-visible:bg-foreground/40"
          />
        </div>
        {/* oxlint-enable jsx-a11y/prefer-tag-over-role */}

        <section
          aria-label={`${coin} orders and fills`}
          className="flex min-h-0 w-full min-w-0 shrink-0 flex-col p-panel @min-[72rem]:w-auto @min-[72rem]:min-w-(--whale-rail-min) @min-[72rem]:flex-1"
        >
          {history}
        </section>
      </div>
    </div>
  );
}
