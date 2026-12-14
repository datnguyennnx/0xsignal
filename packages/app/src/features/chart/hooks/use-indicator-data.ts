import { useEffect, useState, useSyncExternalStore } from "react";
import type { ChartDataPoint, ActiveIndicator } from "@0xsignal/shared";
import { calculateLineIndicator, calculateBandIndicator, isBandIndicator } from "@0xsignal/shared";
import type { IndicatorDataMeta, IndicatorRenderEntry } from "../utils/indicator-data";

/** Hard ceiling on retained entries; the point budget below is the real bound. */
const MAX_CACHE_ENTRIES = 50;
/** Backstop for the whole cache: a 10k-bar series costs 10k points per indicator. */
const MAX_CACHE_POINTS = 250_000;

/** Shared empty result; consumers only read it. */
const EMPTY_ENTRIES = new Map<string, IndicatorRenderEntry>();

const buildParamsKey = (params: Record<string, number>): string => {
  return Object.keys(params)
    .toSorted()
    .map((key) => `${key}:${String(params[key])}`)
    .join("|");
};

/**
 * Stable dataset signature: shape plus the last candle's OHLCV. Array identity is
 * deliberately excluded. Including the last (forming) candle is the conservative
 * choice: a tick that moves its close changes the key and recomputes, so the
 * forming bar is never served stale.
 */
const buildDatasetKey = (data: ChartDataPoint[]): string => {
  const first = data[0];
  const last = data.at(-1);
  if (first === undefined || last === undefined) return "empty";
  return `${data.length}#${first.time}#${first.close}#${last.time}#${last.open}#${last.high}#${last.low}#${last.close}#${last.volume}`;
};

/**
 * Lookup identity for one indicator over one dataset: the dataset signature plus
 * the indicator id and params.
 */
const buildLookupKey = (indicatorId: string, paramsKey: string, datasetKey: string): string =>
  `${indicatorId}#${paramsKey}#${datasetKey}`;

interface CacheSlot {
  readonly entry: IndicatorRenderEntry;
  readonly datasetKey: string;
  readonly points: number;
}

/**
 * One LRU keyed by dataset signature, not array identity, so a re-created candle
 * array reuses the same entries. Bounded two ways: by entry count and by the
 * total number of retained points, because a handful of 10k-bar generations
 * already outweighs the arrays the chart is drawing.
 *
 * `datasetBySlot` records the dataset each mounted hook renders. Any cached
 * generation no mounted slot renders is dead weight: a symbol, interval, or
 * pagination change drops it immediately instead of ageing it out through the LRU.
 */
const entriesByKey = new Map<string, CacheSlot>();
const pointsByDataset = new Map<string, number>();
const datasetBySlot = new Map<object, string>();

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

/** Oldest first, never the entry just written. */
const overBudget = (): boolean =>
  entriesByKey.size > MAX_CACHE_ENTRIES || cachedPoints > MAX_CACHE_POINTS;

const evictToBudget = (): void => {
  while (overBudget()) {
    const oldest = entriesByKey.keys().next().value;
    if (oldest === undefined) return;
    dropEntry(oldest);
  }
};

const cacheEntry = (cacheKey: string, entry: IndicatorRenderEntry, datasetKey: string): void => {
  const points = entry.data.length;
  // A single series larger than the whole budget is drawn but never retained.
  if (points > MAX_CACHE_POINTS) return;
  if (entriesByKey.has(cacheKey)) dropEntry(cacheKey);
  entriesByKey.set(cacheKey, { entry, datasetKey, points });
  pointsByDataset.set(datasetKey, (pointsByDataset.get(datasetKey) ?? 0) + points);
  cachedPoints += points;
  evictToBudget();
};

const pruneDeadDatasets = (): void => {
  if (pointsByDataset.size === 0) return;
  const live = new Set(datasetBySlot.values());
  for (const datasetKey of Array.from(pointsByDataset.keys())) {
    if (live.has(datasetKey)) continue;
    dropDataset(datasetKey);
  }
};

/** Pin a slot to the dataset it renders; every other dataset is released. */
const bindSlotDataset = (slot: object, datasetKey: string): void => {
  if (datasetBySlot.get(slot) === datasetKey) return;
  datasetBySlot.set(slot, datasetKey);
  pruneDeadDatasets();
};

/** Whole-input identity that excludes the per-tick OHLCV of the open candle. */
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

/** The only part of the dataset that changes between ticks. */
const lastCandleSignature = (data: ChartDataPoint[]): string => {
  const last = data.at(-1);
  if (last === undefined) return "";
  return `${last.time}|${last.open}|${last.high}|${last.low}|${last.close}|${last.volume}`;
};

const buildEntries = (
  activeIndicators: ActiveIndicator[],
  data: ChartDataPoint[],
  datasetKey: string,
): Map<string, IndicatorRenderEntry> => {
  if (data.length === 0) return EMPTY_ENTRIES;

  const signature = lastCandleSignature(data);

  const results = new Map<string, IndicatorRenderEntry>();

  for (const indicator of activeIndicators) {
    if (!indicator.visible) continue;

    const paramsKey = buildParamsKey(indicator.params);
    const lookupKey = buildLookupKey(indicator.instanceId, paramsKey, datasetKey);

    const cached = entriesByKey.get(lookupKey);
    if (cached !== undefined) {
      // Bump to front (re-insert to maintain LRU order)
      entriesByKey.delete(lookupKey);
      entriesByKey.set(lookupKey, cached);
      results.set(indicator.instanceId, cached.entry);
      continue;
    }

    const meta: IndicatorDataMeta = {
      // Content version: the overlay re-applies when the open candle moves.
      cacheKey: `${lookupKey}#${signature}`,
    };

    if (isBandIndicator(indicator.instanceId)) {
      const bandData = calculateBandIndicator(indicator, data);
      if (bandData === null || bandData === undefined || bandData.length === 0) continue;

      const entry: IndicatorRenderEntry = {
        type: "band",
        data: bandData,
        meta,
      };
      results.set(indicator.instanceId, entry);
      cacheEntry(lookupKey, entry, datasetKey);
      continue;
    }

    const lineData = calculateLineIndicator(indicator, data);
    if (lineData === null || lineData === undefined || lineData.length === 0) continue;

    const entry: IndicatorRenderEntry = {
      type: indicator.config.output === "histogram" ? "histogram" : "line",
      data: lineData,
      meta,
    };
    results.set(indicator.instanceId, entry);
    cacheEntry(lookupKey, entry, datasetKey);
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

/**
 * Marks the decisions taken while rendering, keyed by a per-hook slot object.
 * A tick only moves the open candle, so the committed series is returned as-is
 * and the recompute is queued for the next painted frame.
 */
const committedBySlot = new WeakMap<object, CommittedEntries>();
const deferredJobs = new Map<object, DeferredJob>();
const frameListeners = new Set<() => void>();

let frameId = 0;
let frameVersion = 0;

const flushFrame = (): void => {
  frameId = 0;
  // Detach the queued jobs before recomputing: a throwing indicator must not keep
  // a 10k-bar dataset reachable, and the frame must still notify its listeners.
  const jobs = Array.from(deferredJobs);
  deferredJobs.clear();

  try {
    for (const [slot, job] of jobs) {
      bindSlotDataset(slot, job.datasetKey);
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

/** Queue the per-slot recompute and make sure a frame is pending. */
const scheduleDeferredJob = (slot: object, job: DeferredJob): void => {
  deferredJobs.set(slot, job);
  scheduleFrame();
};

/**
 * Drop a slot's queued job before its frame runs. Once no job remains the frame
 * has nothing to paint, so cancel it instead of retaining the dataset until the
 * tab becomes visible again.
 */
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
      datasetBySlot.delete(slot);
      pruneDeadDatasets();
    };
  }, [slot]);

  const datasetKey = buildDatasetKey(data);
  const inputsKey = describeInputs(activeIndicators, data);
  const signature = lastCandleSignature(data);

  // The dataset this render draws is the slot's live one; older generations drop.
  bindSlotDataset(slot, datasetKey);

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
