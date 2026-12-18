import { useEffect, useState, useSyncExternalStore } from "react";
import type {
  BandIndicatorDataPoint,
  ChartDataPoint,
  ActiveIndicator,
  IndicatorDataPoint,
} from "@0xsignal/shared";
import {
  calculateLineIndicator,
  calculateBandIndicator,
  getIndicatorBaseId,
  isBandIndicator,
} from "@0xsignal/shared";
import type { IndicatorDataMeta, IndicatorRenderEntry } from "../utils/indicator-data";

/** Hard ceiling on retained entries; the point budget below is the real bound. */
const MAX_CACHE_ENTRIES = 50;
/** Backstop for the whole cache: a 10k-bar series costs 10k points per indicator. */
const MAX_CACHE_POINTS = 250_000;
/** Bars replayed to evaluate the forming tail for bounded-lookback indicators. */
const TAIL_REPLAY_BARS = 2048;

const RECURSIVE_INDICATORS = new Set([
  "ema",
  "superTrend",
  "parabolicSAR",
  "adx",
  "rsi",
  "macd",
  "tsi",
  "stc",
  "vzo",
  "ppo",
  "trix",
  "stochRsi",
  "chaikinOsc",
  "volumeOsc",
  "atr",
  "atrp",
  "keltnerChannels",
  "vwap",
  "obv",
  "pvt",
  "nvi",
  "adLine",
]);

/** Shared empty result; consumers only read it. */
const EMPTY_ENTRIES = new Map<string, IndicatorRenderEntry>();

const buildParamsKey = (params: Record<string, number>): string => {
  return Object.keys(params)
    .toSorted()
    .map((key) => `${key}:${String(params[key])}`)
    .join("|");
};

/** Dataset shape excludes the forming candle's OHLCV so a tick reuses its cache slot. */
const buildDatasetKey = (data: ChartDataPoint[]): string => {
  const first = data[0];
  const last = data.at(-1);
  if (first === undefined || last === undefined) return "empty";
  return `${data.length}#${first.time}#${first.close}#${last.time}`;
};

const buildClosedKey = (data: ChartDataPoint[]): string => {
  if (data.length <= 1) return "empty";
  const first = data[0];
  const last = data.at(-2);
  if (first === undefined || last === undefined) return "empty";
  return `${data.length - 1}#${first.time}#${first.close}#${last.time}#${last.open}#${last.high}#${last.low}#${last.close}#${last.volume}`;
};

const buildLookupKey = (indicatorId: string, paramsKey: string, datasetKey: string): string =>
  `${indicatorId}#${paramsKey}#${datasetKey}`;

interface SeriesBase {
  closedKey: string;
  tailSignature: string;
  hasTail: boolean;
}

interface BandSeriesState extends SeriesBase {
  kind: "band";
  prefix: BandIndicatorDataPoint[];
}

interface LineSeriesState extends SeriesBase {
  kind: "line" | "histogram";
  prefix: IndicatorDataPoint[];
}

type SeriesState = BandSeriesState | LineSeriesState;

interface CacheSlot {
  entry: IndicatorRenderEntry;
  readonly datasetKey: string;
  points: number;
  series: SeriesState;
}

const entriesByKey = new Map<string, CacheSlot>();
const pointsByDataset = new Map<string, number>();
const datasetRefCounts = new Map<string, number>();

let cachedPoints = 0;

const dropEntry = (cacheKey: string): void => {
  const slot = entriesByKey.get(cacheKey);
  if (slot === undefined) return;
  entriesByKey.delete(cacheKey);
  cachedPoints -= slot.points;
  const remaining = (pointsByDataset.get(slot.datasetKey) ?? 0) - slot.points;
  if (remaining > 0) pointsByDataset.set(slot.datasetKey, remaining);
  else pointsByDataset.delete(slot.datasetKey);
};

const dropDataset = (datasetKey: string): void => {
  const doomed: string[] = [];
  for (const [cacheKey, slot] of entriesByKey) {
    if (slot.datasetKey === datasetKey) doomed.push(cacheKey);
  }
  for (const cacheKey of doomed) dropEntry(cacheKey);
};

const overBudget = (): boolean =>
  entriesByKey.size > MAX_CACHE_ENTRIES || cachedPoints > MAX_CACHE_POINTS;

const evictToBudget = (): void => {
  while (overBudget()) {
    const oldest = entriesByKey.keys().next().value;
    if (oldest === undefined) return;
    dropEntry(oldest);
  }
};

const cacheEntry = (
  cacheKey: string,
  entry: IndicatorRenderEntry,
  datasetKey: string,
  series: SeriesState,
): void => {
  const points = entry.data.length;
  if (points > MAX_CACHE_POINTS) return;
  if (entriesByKey.has(cacheKey)) dropEntry(cacheKey);
  entriesByKey.set(cacheKey, { entry, datasetKey, points, series });
  pointsByDataset.set(datasetKey, (pointsByDataset.get(datasetKey) ?? 0) + points);
  cachedPoints += points;
  evictToBudget();
};

const touchCached = (cacheKey: string, slot: CacheSlot): void => {
  entriesByKey.delete(cacheKey);
  entriesByKey.set(cacheKey, slot);
};

const replaceCachedEntry = (
  cacheKey: string,
  slot: CacheSlot,
  entry: IndicatorRenderEntry,
  series: SeriesState,
): void => {
  const nextPoints = entry.data.length;
  const delta = nextPoints - slot.points;
  if (delta !== 0) {
    cachedPoints += delta;
    const total = (pointsByDataset.get(slot.datasetKey) ?? 0) + delta;
    if (total > 0) pointsByDataset.set(slot.datasetKey, total);
    else pointsByDataset.delete(slot.datasetKey);
    slot.points = nextPoints;
  }
  slot.entry = entry;
  slot.series = series;
  touchCached(cacheKey, slot);
  if (slot.points > MAX_CACHE_POINTS) {
    dropEntry(cacheKey);
    return;
  }
  evictToBudget();
};

/** Owned only by committed effect lifetimes, never by an abandoned render. */
const retainDataset = (datasetKey: string): void => {
  datasetRefCounts.set(datasetKey, (datasetRefCounts.get(datasetKey) ?? 0) + 1);
};

const releaseDataset = (datasetKey: string): void => {
  const next = (datasetRefCounts.get(datasetKey) ?? 0) - 1;
  if (next > 0) {
    datasetRefCounts.set(datasetKey, next);
    return;
  }
  datasetRefCounts.delete(datasetKey);
  dropDataset(datasetKey);
};

const describeInputs = (activeIndicators: ActiveIndicator[], data: ChartDataPoint[]): string => {
  const first = data[0];
  const last = data.at(-1);
  let indicatorPart = "";
  for (const indicator of activeIndicators) {
    const visibility = indicator.visible ? "1" : "0";
    indicatorPart += `${indicator.instanceId}:${visibility}:${buildParamsKey(indicator.params)};`;
  }
  const firstTime = first === undefined ? 0 : first.time;
  const firstClose = first === undefined ? 0 : first.close;
  const lastTime = last === undefined ? 0 : last.time;
  return `${data.length}|${firstTime}|${firstClose}|${lastTime}|${indicatorPart}`;
};

const lastCandleSignature = (data: ChartDataPoint[]): string => {
  const last = data.at(-1);
  if (last === undefined) return "";
  return `${last.time}|${last.open}|${last.high}|${last.low}|${last.close}|${last.volume}`;
};

interface DatasetSlice {
  data: ChartDataPoint[];
  closedKey: string;
  forming: ChartDataPoint | undefined;
  signature: string;
  datasetKey: string;
}

const sliceDataset = (data: ChartDataPoint[], datasetKey: string): DatasetSlice => {
  return {
    data,
    closedKey: buildClosedKey(data),
    forming: data.at(-1),
    signature: lastCandleSignature(data),
    datasetKey,
  };
};

const metaFor = (lookupKey: string, signature: string): IndicatorDataMeta => ({
  cacheKey: `${lookupKey}#${signature}`,
});

const replayWindow = (indicator: ActiveIndicator, data: ChartDataPoint[]): ChartDataPoint[] => {
  if (RECURSIVE_INDICATORS.has(getIndicatorBaseId(indicator.instanceId))) return data;
  return data.length > TAIL_REPLAY_BARS ? data.slice(-TAIL_REPLAY_BARS) : data;
};

const resolveBandEntry = (
  indicator: ActiveIndicator,
  slice: DatasetSlice,
  lookupKey: string,
): IndicatorRenderEntry | null => {
  const cached = entriesByKey.get(lookupKey);
  const cachedSeries = cached?.series;
  if (
    cached !== undefined &&
    cachedSeries !== undefined &&
    cachedSeries.kind === "band" &&
    cachedSeries.closedKey === slice.closedKey
  ) {
    if (cachedSeries.tailSignature === slice.signature) {
      touchCached(lookupKey, cached);
      return cached.entry;
    }

    const tailResult = calculateBandIndicator(indicator, replayWindow(indicator, slice.data));
    const tailLast = tailResult?.at(-1);
    const tail =
      slice.forming !== undefined && tailLast !== undefined && tailLast.time === slice.forming.time
        ? tailLast
        : undefined;

    const lostTail = cachedSeries.hasTail ? tail === undefined : tail !== undefined;
    if (!lostTail) {
      const meta = metaFor(lookupKey, slice.signature);
      const data = tail === undefined ? cachedSeries.prefix : [...cachedSeries.prefix, tail];
      const entry: IndicatorRenderEntry = { type: "band", data, meta };
      const series: BandSeriesState = { ...cachedSeries, tailSignature: slice.signature };
      replaceCachedEntry(lookupKey, cached, entry, series);
      return entry;
    }
  }

  const full = calculateBandIndicator(indicator, slice.data);
  if (full === null || full === undefined || full.length === 0) return null;
  const last = full.at(-1);
  const hasTail =
    slice.forming !== undefined && last !== undefined && last.time === slice.forming.time;
  const prefix = hasTail ? full.slice(0, -1) : full;
  const series: BandSeriesState = {
    kind: "band",
    closedKey: slice.closedKey,
    tailSignature: slice.signature,
    hasTail,
    prefix,
  };
  const entry: IndicatorRenderEntry = {
    type: "band",
    data: full,
    meta: metaFor(lookupKey, slice.signature),
  };
  cacheEntry(lookupKey, entry, slice.datasetKey, series);
  return entry;
};

const resolveLineEntry = (
  indicator: ActiveIndicator,
  slice: DatasetSlice,
  lookupKey: string,
): IndicatorRenderEntry | null => {
  const outputKind = indicator.config.output === "histogram" ? "histogram" : "line";
  const cached = entriesByKey.get(lookupKey);
  const cachedSeries = cached?.series;
  if (
    cached !== undefined &&
    cachedSeries !== undefined &&
    cachedSeries.kind === outputKind &&
    cachedSeries.closedKey === slice.closedKey
  ) {
    if (cachedSeries.tailSignature === slice.signature) {
      touchCached(lookupKey, cached);
      return cached.entry;
    }

    const tailResult = calculateLineIndicator(indicator, replayWindow(indicator, slice.data));
    const tailLast = tailResult?.at(-1);
    const tail =
      slice.forming !== undefined && tailLast !== undefined && tailLast.time === slice.forming.time
        ? tailLast
        : undefined;

    const lostTail = cachedSeries.hasTail ? tail === undefined : tail !== undefined;
    if (!lostTail) {
      const meta = metaFor(lookupKey, slice.signature);
      const data = tail === undefined ? cachedSeries.prefix : [...cachedSeries.prefix, tail];
      const entry: IndicatorRenderEntry = { type: outputKind, data, meta };
      const series: LineSeriesState = { ...cachedSeries, tailSignature: slice.signature };
      replaceCachedEntry(lookupKey, cached, entry, series);
      return entry;
    }
  }

  const full = calculateLineIndicator(indicator, slice.data);
  if (full === null || full === undefined || full.length === 0) return null;
  const last = full.at(-1);
  const hasTail =
    slice.forming !== undefined && last !== undefined && last.time === slice.forming.time;
  const prefix = hasTail ? full.slice(0, -1) : full;
  const series: LineSeriesState = {
    kind: outputKind,
    closedKey: slice.closedKey,
    tailSignature: slice.signature,
    hasTail,
    prefix,
  };
  const entry: IndicatorRenderEntry = {
    type: outputKind,
    data: full,
    meta: metaFor(lookupKey, slice.signature),
  };
  cacheEntry(lookupKey, entry, slice.datasetKey, series);
  return entry;
};

const buildEntries = (
  activeIndicators: ActiveIndicator[],
  data: ChartDataPoint[],
  datasetKey: string,
): Map<string, IndicatorRenderEntry> => {
  if (data.length === 0) return EMPTY_ENTRIES;

  const slice = sliceDataset(data, datasetKey);
  const results = new Map<string, IndicatorRenderEntry>();

  for (const indicator of activeIndicators) {
    if (!indicator.visible) continue;

    const paramsKey = buildParamsKey(indicator.params);
    const lookupKey = buildLookupKey(indicator.instanceId, paramsKey, datasetKey);
    const entry = isBandIndicator(indicator.instanceId)
      ? resolveBandEntry(indicator, slice, lookupKey)
      : resolveLineEntry(indicator, slice, lookupKey);
    if (entry !== null) results.set(indicator.instanceId, entry);
  }

  return results;
};

interface CommittedEntries {
  inputsKey: string;
  signature: string;
  datasetKey: string;
  entries: Map<string, IndicatorRenderEntry>;
}

export interface DeferredJob {
  inputsKey: string;
  signature: string;
  datasetKey: string;
  activeIndicators: ActiveIndicator[];
  data: ChartDataPoint[];
}

const committedBySlot = new WeakMap<object, CommittedEntries>();
const deferredJobs = new Map<object, DeferredJob>();
const frameListeners = new Set<() => void>();

let frameId = 0;
let frameVersion = 0;

const flushFrame = (): void => {
  frameId = 0;
  const jobs = Array.from(deferredJobs);
  deferredJobs.clear();

  try {
    for (const [slot, job] of jobs) {
      committedBySlot.set(slot, {
        inputsKey: job.inputsKey,
        signature: job.signature,
        datasetKey: job.datasetKey,
        entries: buildEntries(job.activeIndicators, job.data, job.datasetKey),
      });
    }
  } finally {
    frameVersion += 1;
    for (const listener of frameListeners) listener();
  }
};

const scheduleFrame = (): void => {
  if (frameId !== 0) return;
  frameId = requestAnimationFrame(flushFrame);
};

const scheduleDeferredJob = (slot: object, job: DeferredJob): void => {
  deferredJobs.set(slot, job);
  scheduleFrame();
};

const disposeDeferredJob = (slot: object): void => {
  deferredJobs.delete(slot);
  if (deferredJobs.size === 0 && frameId !== 0) {
    cancelAnimationFrame(frameId);
    frameId = 0;
  }
};

const subscribeFrames = (listener: () => void): (() => void) => {
  frameListeners.add(listener);
  return () => {
    frameListeners.delete(listener);
  };
};

const getFrameVersion = (): number => frameVersion;

export const useIndicatorData = (activeIndicators: ActiveIndicator[], data: ChartDataPoint[]) => {
  const [slot] = useState<object>(() => ({}));
  useSyncExternalStore(subscribeFrames, getFrameVersion);

  useEffect(() => {
    return () => {
      disposeDeferredJob(slot);
      committedBySlot.delete(slot);
    };
  }, [slot]);

  const datasetKey = buildDatasetKey(data);

  useEffect(() => {
    retainDataset(datasetKey);
    return () => {
      releaseDataset(datasetKey);
    };
  }, [datasetKey]);

  const inputsKey = describeInputs(activeIndicators, data);
  const signature = lastCandleSignature(data);
  const committed = committedBySlot.get(slot);

  if (committed === undefined || committed.inputsKey !== inputsKey) {
    const entries = buildEntries(activeIndicators, data, datasetKey);
    committedBySlot.set(slot, { inputsKey, signature, datasetKey, entries });
    deferredJobs.delete(slot);
    return entries;
  }

  if (committed.signature !== signature) {
    scheduleDeferredJob(slot, { inputsKey, signature, datasetKey, activeIndicators, data });
    return committed.entries;
  }

  deferredJobs.delete(slot);
  return committed.entries;
};
