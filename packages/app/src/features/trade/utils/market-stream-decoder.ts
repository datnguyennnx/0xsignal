import type { WsMarketChannel } from "@0xsignal/shared";
import { isRecord } from "@/core/utils/identity";
import {
  isLevelsPair,
  toBookSnapshotPayload,
  type L2BookSnapshotPayload,
  type MarketStreamMeta,
} from "../lib/hl-wire";
import { isTradeBatch } from "../lib/trade-tick";

type MarketStreamChannel = WsMarketChannel | "trades";

export type ControlType = "ready" | "pong" | "reconnecting" | "error";

type DecodedMessage =
  | { kind: "ignore" }
  | {
      kind: "control";
      type: ControlType;
      message?: string | undefined;
    }
  | {
      kind: "market";
      channel: MarketStreamChannel;
      payload: unknown;
      meta?: MarketStreamMeta | undefined;
    };

const CHANNELS: readonly MarketStreamChannel[] = ["candle", "l2Book", "allMids", "trades"];

const isMarketChannel = (s: string): s is MarketStreamChannel =>
  (CHANNELS as readonly string[]).includes(s);

export const parseIncomingMessage = (raw: unknown): unknown => {
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
};

const asEnvelope = (value: unknown): Record<string, unknown> | null =>
  isRecord(value) ? value : null;

export const getControlType = (value: unknown): ControlType | null => {
  const envelope = asEnvelope(value);
  if (!envelope || typeof envelope.type !== "string") return null;
  if (
    envelope.type === "ready" ||
    envelope.type === "pong" ||
    envelope.type === "reconnecting" ||
    envelope.type === "error"
  ) {
    return envelope.type;
  }
  return null;
};

const findChannel = (value: unknown): MarketStreamChannel | null => {
  if (!isRecord(value)) return null;
  if (typeof value.channel === "string" && isMarketChannel(value.channel)) {
    return value.channel;
  }
  if (
    isRecord(value.payload) &&
    typeof value.payload.channel === "string" &&
    isMarketChannel(value.payload.channel)
  ) {
    return value.payload.channel;
  }
  return null;
};

interface CandleWire extends Record<string, unknown> {
  t: unknown;
  o: unknown;
  c: unknown;
  h: unknown;
  l: unknown;
  v: unknown;
}

const hasCandleShape = (value: unknown): value is CandleWire =>
  isRecord(value) &&
  "t" in value &&
  "o" in value &&
  "c" in value &&
  "h" in value &&
  "l" in value &&
  "v" in value;

const isUnknownArray = (value: unknown): value is unknown[] => Array.isArray(value);

const extractCandlePayload = (value: unknown): unknown[] | null => {
  if (isUnknownArray(value)) return value;
  if (hasCandleShape(value)) return [value];
  return null;
};

/**
 * Extract L2 book payload from the WS wire contract.
 *
 * The hub emits the merged book as `data.snapshot.levels`; the direct shape
 * puts `levels` straight on `data`.
 */
const extractOrderbookPayload = (
  dataField: unknown,
  envelopeNSigFigs?: number,
): { payload: L2BookSnapshotPayload; nSigFigs?: number | undefined } | null => {
  if (!isRecord(dataField)) return null;

  const levelsSource = isRecord(dataField.snapshot) ? dataField.snapshot : dataField;
  const levels = levelsSource.levels;
  if (!isLevelsPair(levels)) return null;

  const rawNSigFigs = dataField.nSigFigs ?? levelsSource.nSigFigs;
  return {
    payload: toBookSnapshotPayload({
      levels,
      time: levelsSource.time,
      degraded: levelsSource.degraded,
    }),
    nSigFigs:
      typeof rawNSigFigs === "number" && Number.isFinite(rawNSigFigs)
        ? rawNSigFigs
        : envelopeNSigFigs,
  };
};

const unwrapMarketPayload = (value: unknown): unknown => {
  const envelope = asEnvelope(value);
  if (!envelope) return value;
  if (envelope.data !== undefined) return envelope.data;
  if (envelope.payload !== undefined) return envelope.payload;
  return value;
};

export function decodeMarketWsMessage(
  raw: unknown,
  expectedChannel: MarketStreamChannel,
): DecodedMessage {
  const parsed = parseIncomingMessage(raw);
  const controlType = getControlType(parsed);
  if (controlType) {
    const envelope = asEnvelope(parsed);
    const message = typeof envelope?.message === "string" ? envelope.message : undefined;
    return { kind: "control", type: controlType, message };
  }

  const envelope = asEnvelope(parsed);
  const rootType = typeof envelope?.type === "string" ? envelope.type : null;
  if (rootType !== null && rootType !== "" && rootType !== "market") {
    return { kind: "ignore" };
  }

  const channel = findChannel(parsed) ?? expectedChannel;
  if (channel !== expectedChannel) {
    return { kind: "ignore" };
  }

  const envelopeNSigFigs =
    typeof envelope?.nSigFigs === "number" && Number.isFinite(envelope.nSigFigs)
      ? envelope.nSigFigs
      : undefined;
  const envelopeInterval = typeof envelope?.interval === "string" ? envelope.interval : undefined;
  const envelopeCoin = typeof envelope?.coin === "string" ? envelope.coin : undefined;
  const rootPayload = unwrapMarketPayload(parsed);

  if (channel === "candle") {
    const candlePayload = extractCandlePayload(rootPayload);
    if (candlePayload === null) return { kind: "ignore" };
    const meta: MarketStreamMeta | undefined =
      envelopeInterval !== undefined || envelopeCoin !== undefined
        ? {
            ...(envelopeInterval !== undefined && { interval: envelopeInterval }),
            ...(envelopeCoin !== undefined && { coin: envelopeCoin }),
          }
        : undefined;
    return { kind: "market", channel, payload: candlePayload, meta };
  }

  if (channel === "l2Book") {
    const result = extractOrderbookPayload(
      isRecord(rootPayload) ? rootPayload : {},
      envelopeNSigFigs,
    );
    if (!result) return { kind: "ignore" };
    return {
      kind: "market",
      channel,
      payload: result.payload,
      meta: result.nSigFigs === undefined ? undefined : { nSigFigs: result.nSigFigs },
    };
  }

  if (channel === "trades") {
    if (!isTradeBatch(rootPayload)) return { kind: "ignore" };
    return {
      kind: "market",
      channel,
      payload: rootPayload,
      meta: envelopeCoin === undefined ? undefined : { coin: envelopeCoin },
    };
  }

  return { kind: "market", channel, payload: rootPayload };
}

const unwrapTickerPayload = (value: unknown): unknown => {
  if (!isRecord(value)) return value;
  return value.ticker ?? value.allMids ?? value.mids ?? value;
};

export { unwrapTickerPayload };
