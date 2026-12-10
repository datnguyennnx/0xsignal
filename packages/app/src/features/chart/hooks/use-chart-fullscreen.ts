import { useCallback, useEffect, useRef, useState } from "react";
import { CHART_INTERVAL_RESTORE_MS } from "@/lib/timing";

const supportsNativeFullscreen =
  typeof document !== "undefined" &&
  typeof document.documentElement.requestFullscreen === "function";

interface UseChartFullscreenParams {
  interval: string;
  onIntervalChange: (interval: string) => void;
}

export function useChartFullscreen({ interval, onIntervalChange }: UseChartFullscreenParams) {
  const panelRef = useRef<HTMLDivElement>(null);
  const intervalRestoreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = useCallback(() => {
    const panel = panelRef.current;
    if (!panel) return;

    if (!supportsNativeFullscreen) {
      setIsFullscreen((prev) => !prev);
      return;
    }

    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    // A refused request (permissions policy, stale activation) leaves state to the listener.
    void panel.requestFullscreen().catch(() => {});
  }, []);

  useEffect(() => {
    if (!supportsNativeFullscreen) return () => {};

    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === panelRef.current);
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  const isFallbackFullscreen = isFullscreen && !supportsNativeFullscreen;

  const handleIntervalChange = useCallback(
    (newInterval: string) => {
      if (newInterval === interval) return;
      onIntervalChange(newInterval);
      if (isFallbackFullscreen) {
        if (intervalRestoreTimerRef.current !== null) {
          clearTimeout(intervalRestoreTimerRef.current);
        }
        // render-path-allow: fallback fullscreen exit delay, not a render-loop timer.
        intervalRestoreTimerRef.current = setTimeout(() => {
          intervalRestoreTimerRef.current = null;
          setIsFullscreen(false);
        }, CHART_INTERVAL_RESTORE_MS);
      }
    },
    [interval, onIntervalChange, isFallbackFullscreen],
  );

  useEffect(
    () => () => {
      if (intervalRestoreTimerRef.current !== null) {
        clearTimeout(intervalRestoreTimerRef.current);
        intervalRestoreTimerRef.current = null;
      }
    },
    [],
  );

  return { panelRef, isFullscreen, isFallbackFullscreen, toggleFullscreen, handleIntervalChange };
}
