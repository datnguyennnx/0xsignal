import type { ChartDataPoint } from "@0xsignal/shared";

export const MAX_BUFFERED_CANDLES = 10_000;
const EVICT_TARGET = 5_000;

const sameBar = (a: ChartDataPoint, b: ChartDataPoint): boolean =>
  a.time === b.time &&
  a.open === b.open &&
  a.high === b.high &&
  a.low === b.low &&
  a.close === b.close &&
  a.volume === b.volume;

const sameBars = (a: readonly ChartDataPoint[], b: readonly ChartDataPoint[]): boolean =>
  a.length === b.length && a.every((bar, index) => bar === b[index]);

const isNonDecreasing = (bars: readonly ChartDataPoint[]): boolean => {
  for (let i = 1; i < bars.length; i += 1) {
    const previous = bars[i - 1];
    const current = bars[i];
    if (previous !== undefined && current !== undefined && previous.time > current.time) {
      return false;
    }
  }
  return true;
};

/**
 * Merge two time-sorted arrays, emitting each timestamp once. `preferExisting`
 * keeps the bar already stored on a tie; otherwise the incoming bar wins.
 * Forming-bar ticks and appends take copy-on-change fast paths; unchanged
 * ticks reuse the stored array so React selectors keep their identity.
 */
export function mergeSortedBars(
  existing: ChartDataPoint[],
  incoming: readonly ChartDataPoint[],
  preferExisting: boolean,
): ChartDataPoint[] {
  if (incoming.length === 0) return existing;

  if (existing.length === 0) {
    const result: ChartDataPoint[] = [];
    for (const item of incoming) {
      const previous = result.at(-1);
      if (previous !== undefined && previous.time === item.time) {
        if (!preferExisting) result[result.length - 1] = item;
        continue;
      }
      result.push(item);
    }
    return result;
  }

  const tail = existing.at(-1);

  if (tail !== undefined && incoming.every((bar) => bar.time === tail.time)) {
    if (preferExisting) return existing;
    const chosen = incoming.at(-1);
    if (chosen === undefined || sameBar(tail, chosen)) return existing;
    const next = existing.slice();
    next[next.length - 1] = chosen;
    return next;
  }

  if (
    tail !== undefined &&
    incoming[0] !== undefined &&
    incoming[0].time > tail.time &&
    isNonDecreasing(incoming)
  ) {
    const next = existing.slice();
    for (const item of incoming) {
      const previous = next.at(-1);
      if (previous !== undefined && previous.time === item.time) {
        if (!preferExisting) next[next.length - 1] = item;
        continue;
      }
      next.push(item);
    }
    return next;
  }

  const result: ChartDataPoint[] = [];
  const push = (item: ChartDataPoint): void => {
    const previous = result.at(-1);
    if (previous !== undefined && previous.time === item.time) {
      if (!preferExisting) result[result.length - 1] = item;
      return;
    }
    result.push(item);
  };

  let i = 0;
  let j = 0;
  while (i < existing.length && j < incoming.length) {
    const left = existing[i];
    const right = incoming[j];
    if (left === undefined || right === undefined) break;
    if (left.time < right.time) {
      push(left);
      i++;
    } else if (left.time > right.time) {
      push(right);
      j++;
    } else {
      push(preferExisting ? left : right);
      i++;
      j++;
    }
  }
  while (i < existing.length) {
    const left = existing[i];
    if (left === undefined) break;
    push(left);
    i++;
  }
  while (j < incoming.length) {
    const right = incoming[j];
    if (right === undefined) break;
    push(right);
    j++;
  }
  return sameBars(result, existing) ? existing : result;
}

export function writeCandleKey(
  current: Record<string, ChartDataPoint[]>,
  key: string,
  bars: ChartDataPoint[],
  evictedKeys: readonly string[],
): Record<string, ChartDataPoint[]> {
  const bounded =
    bars.length > MAX_BUFFERED_CANDLES ? bars.slice(bars.length - EVICT_TARGET) : bars;
  const candleData = { ...current, [key]: bounded };
  for (const evictedKey of evictedKeys) delete candleData[evictedKey];
  return candleData;
}
