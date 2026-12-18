import { normalizeCandle, normalizeSymbol } from "@0xsignal/shared";
import type {
  AggregatedMarket,
  Candle,
  CandleResponse,
  ChartDataPoint,
  MarketTicker,
  RecentCandleResponse,
  WsMarketInterval,
} from "@0xsignal/shared";
import type { AssetCtxSnapshot } from "@/core/market-stream-port";
import { API_BASE, fetchJson, toNumberOrNull } from "./client";
import type { MarketPrice, MarketQuote } from "./types";

const toChartDataPoints = (candles: readonly Candle[]): ChartDataPoint[] =>
  candles.flatMap((candle) => normalizeCandle(candle) ?? []);

/** The one canonical price lookup; `null` means the ticker carried no price. */
const canonicalMid = (ticker: MarketTicker): number | null =>
  toNumberOrNull(ticker.mid) ?? toNumberOrNull(ticker.midPx) ?? toNumberOrNull(ticker.markPx);

const finiteOrNull = (value: number | null | undefined): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

interface PriceFields {
  readonly markPx: number | null;
  readonly midPx: number | null;
  readonly mid: number | null;
  readonly prevDayPx: number | null;
  readonly volume24h: number | null;
  readonly openInterest: number | null;
  readonly funding: number | null;
}

function buildMarketPrice(symbol: string, fields: PriceFields): MarketPrice {
  const price =
    fields.markPx !== null && fields.markPx !== 0
      ? fields.markPx
      : fields.midPx !== null && fields.midPx !== 0
        ? fields.midPx
        : fields.mid;
  const change24h =
    price !== null && fields.prevDayPx !== null && fields.prevDayPx !== 0
      ? ((price - fields.prevDayPx) / fields.prevDayPx) * 100
      : null;

  const quote: MarketQuote =
    price === null
      ? null
      : {
          price,
          change24h,
          volume24h: fields.volume24h,
          openInterest: fields.openInterest,
          funding: fields.funding,
          markPx: fields.markPx,
          midPx: fields.midPx,
          prevDayPx: fields.prevDayPx,
        };

  return {
    symbol,
    quote,
    price: price ?? 0,
    change24h,
    volume24h: fields.volume24h,
    openInterest: fields.openInterest,
    funding: fields.funding,
    markPx: fields.markPx,
    midPx: fields.midPx,
    prevDayPx: fields.prevDayPx,
    timestamp: new Date(),
  };
}

function isMarketList(value: unknown): value is readonly AggregatedMarket[] {
  return Array.isArray(value);
}

export function findMarketByCoin(
  markets: readonly AggregatedMarket[] | undefined,
  rawCoin: string,
): AggregatedMarket | undefined {
  if (!isMarketList(markets) || rawCoin === "") return undefined;
  const key = rawCoin.toLowerCase();
  return markets.find((market) => market.rawCoin.toLowerCase() === key);
}

export interface LiveQuoteSources {
  readonly symbol: string;
  readonly ctx?:
    | Pick<AssetCtxSnapshot, "markPx" | "prevDayPx" | "funding" | "dayNtlVlm" | "openInterest">
    | undefined;
  readonly market?:
    | Pick<AggregatedMarket, "markPx" | "prevDayPx" | "funding" | "dayNtlVlm" | "openInterest">
    | undefined;
}

export function marketPriceFromLive({ symbol, ctx, market }: LiveQuoteSources): MarketPrice | null {
  if (ctx === undefined && market === undefined) return null;

  const liveMarkPx = finiteOrNull(ctx?.markPx);
  const marketMarkPx = toNumberOrNull(market?.markPx);
  const markPx = liveMarkPx !== null && liveMarkPx !== 0 ? liveMarkPx : marketMarkPx;
  if (markPx === null || markPx === 0) return null;

  return buildMarketPrice(normalizeSymbol(symbol), {
    markPx,
    midPx: null,
    mid: null,
    prevDayPx: finiteOrNull(ctx?.prevDayPx) ?? toNumberOrNull(market?.prevDayPx),
    volume24h: finiteOrNull(ctx?.dayNtlVlm) ?? toNumberOrNull(market?.dayNtlVlm),
    openInterest: finiteOrNull(ctx?.openInterest) ?? toNumberOrNull(market?.openInterest),
    funding: finiteOrNull(ctx?.funding) ?? toNumberOrNull(market?.funding),
  });
}

export function getMarkets() {
  return fetchJson<AggregatedMarket[]>(`${API_BASE}/markets`);
}

export async function getCandles(params: {
  symbol: string;
  interval: WsMarketInterval;
  exchange?: string;
  startTime?: number;
  endTime?: number;
  limit?: number;
}): Promise<ChartDataPoint[]> {
  const query = new URLSearchParams({
    symbol: normalizeSymbol(params.symbol),
    interval: params.interval,
  });

  if (params.exchange !== undefined) {
    query.set("exchange", params.exchange);
  }
  if (params.startTime !== undefined) {
    query.set("start_time", new Date(params.startTime).toISOString());
  }
  if (params.endTime !== undefined) {
    query.set("end_time", new Date(params.endTime).toISOString());
  }
  if (params.limit !== undefined) {
    query.set("limit", String(params.limit));
  }

  const payload = await fetchJson<CandleResponse>(`${API_BASE}/candles?${query.toString()}`);
  return toChartDataPoints(payload.candles);
}

export async function getRecentChartLane(params: {
  symbol: string;
  interval: WsMarketInterval;
  limit?: number;
  endTime?: number;
}): Promise<ChartDataPoint[]> {
  const query = new URLSearchParams({
    symbol: normalizeSymbol(params.symbol),
    interval: params.interval,
  });

  if (params.limit !== undefined) {
    query.set("limit", String(params.limit));
  }
  if (params.endTime !== undefined) {
    query.set("end_time", new Date(params.endTime).toISOString());
  }

  const payload = await fetchJson<RecentCandleResponse>(
    `${API_BASE}/candles/recent?${query.toString()}`,
  );
  return toChartDataPoints(payload.candles);
}

export function getTicker(symbol: string) {
  return fetchJson<MarketTicker>(
    `${API_BASE}/ticker?symbol=${encodeURIComponent(normalizeSymbol(symbol))}`,
  );
}

export function getTradeAnnotation(symbol: string) {
  return fetchJson<{
    symbol: string;
    annotation?: {
      category?: string;
      description?: string;
      displayName?: string;
      keywords?: string[];
    } | null;
  }>(`${API_BASE}/trade-annotation?symbol=${encodeURIComponent(normalizeSymbol(symbol))}`);
}

export async function getMarketPrice(symbol: string): Promise<MarketPrice> {
  const normalizedSymbol = normalizeSymbol(symbol);
  // A failed ticker must reject: fabricated zeros are indistinguishable from a real
  // price of 0 and they defeat the React Query error path that renders the retry state.
  const ticker = await getTicker(normalizedSymbol);
  const resolvedSymbol =
    typeof ticker.symbol === "string" && ticker.symbol.trim().length > 0
      ? ticker.symbol
      : normalizedSymbol;

  return buildMarketPrice(resolvedSymbol, {
    markPx: toNumberOrNull(ticker.markPx),
    midPx: toNumberOrNull(ticker.midPx),
    mid: canonicalMid(ticker),
    prevDayPx: toNumberOrNull(ticker.prevDayPx),
    volume24h: toNumberOrNull(ticker.dayNtlVlm),
    openInterest: toNumberOrNull(ticker.openInterest),
    funding: toNumberOrNull(ticker.funding),
  });
}
