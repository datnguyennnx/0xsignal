import { useSyncExternalStore } from "react";

import { readRootStyle } from "@/lib/css-tokens";
import { toRgb } from "./color";
import { buildLengthContext, resolveLength, type LengthContext } from "./css-length";

export const CHART_TOKENS = [
  "--data-grid",
  "--data-axis",
  "--data-crosshair",
  "--market-up",
  "--market-down",
  "--data-volume",
  "--gain",
  "--loss",
  "--warn",
  "--info",
  "--muted-foreground",
  "--data-series-1",
  "--data-series-2",
  "--data-series-3",
  "--data-series-4",
  "--data-series-5",
  "--data-series-6",
  "--data-series-7",
  "--data-series-8",
] as const;

export type ChartToken = (typeof CHART_TOKENS)[number];

export interface ChartThemeSnapshot {
  version: number;
  colors: Record<string, string>;
  fontSize: number;
}

const SERIES_TOKENS = [
  "--data-series-1",
  "--data-series-2",
  "--data-series-3",
  "--data-series-4",
  "--data-series-5",
  "--data-series-6",
  "--data-series-7",
  "--data-series-8",
] as const;

const resolveToken = (style: CSSStyleDeclaration | null, token: ChartToken): string =>
  style === null ? toRgb("") : toRgb(style.getPropertyValue(token).trim());

const resolveColors = (style: CSSStyleDeclaration | null): Record<string, string> =>
  Object.fromEntries(CHART_TOKENS.map((token) => [token, resolveToken(style, token)]));

const FALLBACK_FONT_SIZE = 12;

const readLengthContext = (style: CSSStyleDeclaration): LengthContext =>
  buildLengthContext(style, {
    widthPx: typeof window === "undefined" ? 0 : window.innerWidth,
    heightPx: typeof window === "undefined" ? 0 : window.innerHeight,
  });

const resolveFontSize = (style: CSSStyleDeclaration | null): number => {
  if (style === null) return FALLBACK_FONT_SIZE;
  const raw = (style.getPropertyValue("--text-data") ?? "").trim();
  if (raw === "") return FALLBACK_FONT_SIZE;
  const resolution = resolveLength(raw, readLengthContext(style));
  return resolution.status === "resolved" && resolution.px > 0 ? resolution.px : FALLBACK_FONT_SIZE;
};

/** Static seed: one computed-style read at module load; render reads stay cached. */
const fallbackSnapshot = (): ChartThemeSnapshot => {
  const style = readRootStyle();
  return {
    version: 0,
    colors: resolveColors(style),
    fontSize: resolveFontSize(style),
  };
};

const buildSnapshot = (version: number): ChartThemeSnapshot => {
  // One computed-style read feeds all 20 tokens and the font size.
  const style = readRootStyle();
  return {
    version,
    colors: resolveColors(style),
    fontSize: resolveFontSize(style),
  };
};

const staticSnapshot = fallbackSnapshot();
let snapshot: ChartThemeSnapshot | null = null;
let snapshotRoot: Document | null = null;
let observer: MutationObserver | null = null;
let observedRoot: Document | null = null;
let hydratedRoot: Document | null | undefined;
const listeners = new Map<() => void, number>();

const currentRoot = (): Document | null => (typeof document === "undefined" ? null : document);

/** Cached only: safe to call from render, never touches computed style. */
const readSnapshot = (): ChartThemeSnapshot =>
  snapshot !== null && snapshotRoot === currentRoot() ? snapshot : staticSnapshot;

const rebuild = (): ChartThemeSnapshot => {
  snapshot = buildSnapshot((snapshot?.version ?? -1) + 1);
  snapshotRoot = currentRoot();
  return snapshot;
};

export const getChartTheme = (): ChartThemeSnapshot =>
  snapshot === null || snapshotRoot !== currentRoot() ? rebuild() : snapshot;

/** Fresh read for imperative consumers (chart options) that must follow a resize. */
export const getChartFontSize = (): number => resolveFontSize(readRootStyle());

const notify = (): void => {
  rebuild();
  for (const listener of listeners.keys()) listener();
};

let notifyHandle: number | null = null;

/**
 * Attribute mutations arrive in batches (a settings write touches several
 * attributes). Re-resolving the 20 chart tokens once per frame keeps a slider
 * drag from rebuilding the snapshot on every input event.
 */
const scheduleNotify = (): void => {
  if (typeof requestAnimationFrame !== "function") {
    notify();
    return;
  }
  if (notifyHandle !== null) return;
  notifyHandle = requestAnimationFrame(() => {
    notifyHandle = null;
    notify();
  });
};

const cancelNotifyFrame = (): void => {
  if (notifyHandle === null) return;
  if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(notifyHandle);
  notifyHandle = null;
};

const observeTheme = (): void => {
  const root = currentRoot();
  if (root === null) return;
  if (typeof MutationObserver === "undefined") return;
  if (observer !== null && observedRoot === root) return;
  observer?.disconnect();
  cancelNotifyFrame();
  observer = new MutationObserver(scheduleNotify);
  observedRoot = root;
  // Only attributes the chart palette depends on: theme class and market colours.
  // `style` changes are density/knob values and cannot alter a chart token.
  observer.observe(root.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-market-colors"],
  });
};

export const subscribeChartTheme = (listener: () => void): (() => void) => {
  listeners.set(listener, (listeners.get(listener) ?? 0) + 1);
  observeTheme();
  const root = currentRoot();
  if ((snapshot === null || snapshotRoot !== root) && hydratedRoot !== root) {
    hydratedRoot = root;
    // Resolve the tokens off the render path, once per frame at most.
    scheduleNotify();
  }
  return () => {
    const count = listeners.get(listener);
    if (count === undefined) return;
    if (count > 1) {
      listeners.set(listener, count - 1);
      return;
    }
    listeners.delete(listener);
    if (listeners.size > 0) return;
    observer?.disconnect();
    observer = null;
    observedRoot = null;
    hydratedRoot = undefined;
    cancelNotifyFrame();
  };
};

export const useChartTheme = (): ChartThemeSnapshot =>
  useSyncExternalStore(subscribeChartTheme, readSnapshot, readSnapshot);

/** Series identity, never gain/loss: the hash only picks a slot of the categorical ramp. */
export const getSeriesColor = (seed: string): string => {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = Math.imul(hash, 31) + (seed.codePointAt(i) ?? 0);
  }
  const token = SERIES_TOKENS[Math.abs(hash) % SERIES_TOKENS.length];
  return readSnapshot().colors[token];
};
