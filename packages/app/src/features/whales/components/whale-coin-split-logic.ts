export const MIN_CHART_PERCENT = 55;
export const MAX_CHART_PERCENT = 80;

export function clampPercent(value: number, minPercent: number, maxPercent: number): number {
  return Math.min(maxPercent, Math.max(minPercent, value));
}

export function effectiveMaxPercent(containerWidthPx: number, railMinWidthPx: number): number {
  if (containerWidthPx <= 0) return MAX_CHART_PERCENT;
  const layoutMax = 100 - (railMinWidthPx / containerWidthPx) * 100;
  return clampPercent(layoutMax, MIN_CHART_PERCENT, MAX_CHART_PERCENT);
}

export function stepRenderedPercent(
  renderedPercent: number,
  deltaPercent: number,
  minPercent: number,
  maxPercent: number,
): number {
  return clampPercent(renderedPercent + deltaPercent, minPercent, maxPercent);
}
