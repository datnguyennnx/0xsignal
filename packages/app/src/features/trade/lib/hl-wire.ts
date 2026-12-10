import type { WsMarketInterval, WsMarketSubscription } from "@0xsignal/shared";
import type { MarketStreamMeta } from "../utils/market-stream-decoder";
import { convertToCandlePayload, isRecord } from "../utils/market-stream-decoder";
import { readBookSnapshot, type BookDegradedLeg } from "./l2-book-merge";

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

const isLevelPair = (value: unknown): value is [unknown[], unknown[]] =>
  Array.isArray(value) && value.length === 2 && Array.isArray(value[0]) && Array.isArray(value[1]);

interface MarketBookSnapshot {
  readonly type: "snapshot";
  readonly levels: readonly [readonly unknown[], readonly unknown[]];
  readonly time?: number;
  readonly degraded?: readonly BookDegradedLeg[];
}

const readBookDegraded = (value: unknown): readonly BookDegradedLeg[] | undefined => {
  if (!isRecord(value) || !Array.isArray(value.degraded)) return undefined;
  const candidates: unknown[] = value.degraded;
  const legs: BookDegradedLeg[] = [];
  for (const leg of candidates) {
    if (leg !== "fast" && leg !== "slow") return undefined;
    legs.push(leg);
  }
  return legs;
};

interface BookFrameEvent {
  readonly levels: readonly [readonly unknown[], readonly unknown[]];
  readonly time: number;
  readonly degraded?: readonly BookDegradedLeg[];
}

export const decodeBookFrame = (event: unknown): BookFrameEvent | null => {
  const snapshot = readBookSnapshot(event);
  if (snapshot === null) return null;
  const degraded = readBookDegraded(event);
  return {
    levels: snapshot.levels,
    time: snapshot.time,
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
    if (!isRecord(event) || !isLevelPair(event.levels)) return null;
    const meta: MarketStreamMeta = {
      coin: frameSymbol,
      ...(subscription.nSigFigs != null && { nSigFigs: subscription.nSigFigs }),
    };
    const degraded = readBookDegraded(event);
    const time =
      typeof event.time === "number" && Number.isFinite(event.time) ? event.time : undefined;
    return {
      data: {
        type: "snapshot",
        levels: event.levels,
        ...(degraded !== undefined && { degraded }),
        ...(time !== undefined && { time }),
      } satisfies MarketBookSnapshot,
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
