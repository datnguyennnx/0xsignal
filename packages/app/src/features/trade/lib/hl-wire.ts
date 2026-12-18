import type { ChartDataPoint, WsMarketInterval, WsMarketSubscription } from "@0xsignal/shared";
import { normalizeCandle } from "@0xsignal/shared";
import type { MarketStreamMeta } from "@/core/market-stream-port";
import { isRecord } from "@/core/utils/identity";
import { MAX_BOOK_DEPTH } from "@/core/utils/hyperliquid";

export type { MarketStreamMeta } from "@/core/market-stream-port";

export interface DirectL2BookParams {
  readonly coin: string;
  readonly nSigFigs?: 2 | 3 | 4 | 5;
}

export interface DirectCandleParams {
  readonly coin: string;
  readonly interval: WsMarketInterval;
}

export interface DirectTradesParams {
  readonly coin: string;
}

const DEFAULT_INTERVAL: WsMarketInterval = "1h";

export const toL2BookParams = (
  coin: string,
  nSigFigs: DirectL2BookParams["nSigFigs"] | null,
): DirectL2BookParams => (nSigFigs == null ? { coin } : { coin, nSigFigs });

export const toCandleParams = (
  coin: string,
  interval: WsMarketInterval | undefined,
): DirectCandleParams => ({ coin, interval: interval ?? DEFAULT_INTERVAL });

export const toTradesParams = (coin: string): DirectTradesParams => ({ coin });

export interface RawL2Level {
  readonly px: string;
  readonly sz: string;
  readonly n: number;
}

export type LevelsPair = readonly [readonly RawL2Level[], readonly RawL2Level[]];

export type BookDegradedLeg = "fast" | "slow";

/** L2 book snapshot — first message after subscribe. */
export interface L2BookSnapshotPayload {
  type: "snapshot";
  levels: LevelsPair;
  readonly time?: number;
  readonly degraded?: readonly BookDegradedLeg[];
}

// The wire contract is trusted for level shape; only the container is validated.
export const isLevelsPair = (value: unknown): value is LevelsPair =>
  Array.isArray(value) && value.length === 2 && Array.isArray(value[0]) && Array.isArray(value[1]);

const isUnknownArray = (value: unknown): value is unknown[] => Array.isArray(value);

const isBookDegradedLeg = (value: unknown): value is BookDegradedLeg =>
  value === "fast" || value === "slow";

export const readBookDegraded = (value: unknown): readonly BookDegradedLeg[] | undefined => {
  if (!isUnknownArray(value)) return undefined;
  const legs: BookDegradedLeg[] = [];
  for (const leg of value) {
    if (!isBookDegradedLeg(leg)) return undefined;
    legs.push(leg);
  }
  return legs;
};

export const readWireTime = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

export const isL2BookSnapshotPayload = (value: unknown): value is L2BookSnapshotPayload =>
  isRecord(value) && value.type === "snapshot" && isLevelsPair(value.levels);

const sliceSide = (side: readonly RawL2Level[]): RawL2Level[] => side.slice(0, MAX_BOOK_DEPTH);

const sliceLevels = (levels: LevelsPair): [RawL2Level[], RawL2Level[]] => [
  sliceSide(levels[0]),
  sliceSide(levels[1]),
];

export const toBookSnapshotPayload = (source: {
  readonly levels: LevelsPair;
  readonly time?: unknown;
  readonly degraded?: unknown;
}): L2BookSnapshotPayload => {
  const time = readWireTime(source.time);
  const degraded = readBookDegraded(source.degraded);
  return {
    type: "snapshot",
    levels: sliceLevels(source.levels),
    ...(time !== undefined && { time }),
    ...(degraded !== undefined && { degraded }),
  };
};

export interface WireBookFrame {
  readonly levels: LevelsPair;
  readonly time: unknown;
  readonly degraded: unknown;
  readonly fast: unknown;
}

export const readWireBookFrame = (event: unknown): WireBookFrame | null => {
  if (!isRecord(event)) return null;
  const levels = event.levels;
  if (isLevelsPair(levels)) {
    return { levels, time: event.time, degraded: event.degraded, fast: event.fast };
  }
  const nested = event.data;
  if (!isRecord(nested)) return null;
  const nestedLevels = nested.levels;
  if (!isLevelsPair(nestedLevels)) return null;
  return {
    levels: nestedLevels,
    time: nested.time,
    degraded: nested.degraded,
    fast: nested.fast,
  };
};

export interface BookFrameEvent {
  readonly levels: LevelsPair;
  readonly time: number;
  readonly degraded?: readonly BookDegradedLeg[];
}

export interface DecodedBookFrame extends BookFrameEvent {
  readonly levels: [RawL2Level[], RawL2Level[]];
}

export const decodeBookFrame = (event: unknown): DecodedBookFrame | null => {
  const source = readWireBookFrame(event);
  if (source === null) return null;
  const degraded = readBookDegraded(source.degraded);
  return {
    levels: sliceLevels(source.levels),
    time: readWireTime(source.time) ?? Date.now(),
    ...(degraded !== undefined && { degraded }),
  };
};

export interface MarketFrame {
  readonly data: unknown;
  readonly meta: MarketStreamMeta | undefined;
}

export function toMarketFrame(
  subscription: WsMarketSubscription,
  frameSymbol: string,
  event: unknown,
): MarketFrame | null {
  if (subscription.channel === "allMids") {
    if (!isRecord(event) || !isRecord(event.mids)) return null;
    return { data: event.mids, meta: undefined };
  }

  if (subscription.channel === "trades") {
    return Array.isArray(event) ? { data: event, meta: { coin: frameSymbol } } : null;
  }

  if (subscription.channel === "l2Book") {
    const source = readWireBookFrame(event);
    if (source === null) return null;
    const meta: MarketStreamMeta = {
      coin: frameSymbol,
      ...(subscription.nSigFigs != null && { nSigFigs: subscription.nSigFigs }),
    };
    return {
      data: toBookSnapshotPayload({
        levels: source.levels,
        time: source.time,
        degraded: source.degraded,
      }),
      meta,
    };
  }

  if (subscription.channel === "candle") {
    const candles = convertToCandlePayload(event);
    if (candles.length === 0) return null;
    return {
      data: candles,
      meta: {
        coin: frameSymbol,
        ...(subscription.interval !== undefined && { interval: subscription.interval }),
      },
    };
  }

  return null;
}

export const convertToCandlePayload = (value: unknown): ChartDataPoint[] => {
  const items = Array.isArray(value) ? value : isRecord(value) ? [value] : [];
  const result: ChartDataPoint[] = [];
  for (const item of items) {
    if (!isRecord(item)) continue;
    const candle = normalizeCandle(item);
    if (candle !== null) result.push(candle);
  }
  return result;
};
