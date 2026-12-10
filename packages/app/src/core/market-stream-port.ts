import type { WsMarketSubscription } from "@0xsignal/shared";

export type MarketStreamSource = "direct" | "backend";
export type MarketStreamConnectionState =
  | "idle"
  | "connecting"
  | "connected"
  | "fallback"
  | "offline";

export interface MarketStreamStatus {
  readonly source: MarketStreamSource;
  readonly state: MarketStreamConnectionState;
  readonly reason: string | null;
}

export interface MarketStreamMeta {
  readonly coin?: string;
  readonly interval?: string;
  readonly nSigFigs?: number;
}

export interface MarketStreamCallbacks {
  onMessage: (data: unknown, channel: string, meta?: MarketStreamMeta) => void;
  onConnectionChange?: (connected: boolean) => void;
  onError?: (error: Error) => void;
}

export interface MarketStreamSubscription {
  unsubscribe(): void;
}

export interface MarketStreamPort {
  subscribe(
    subscription: WsMarketSubscription,
    callbacks: MarketStreamCallbacks,
  ): Promise<MarketStreamSubscription>;
  getStatus(): MarketStreamStatus;
  reconnectIfStale?(maxAgeMs?: number): void;
}

export type MarketStreamFactory = () => MarketStreamPort;

export const MAX_TRADE_TICKS = 50;

export interface AssetCtxSnapshot {
  readonly markPx: number;
  readonly prevDayPx: number;
  readonly funding: number;
  readonly dayNtlVlm: number;
  readonly openInterest: number;
  readonly oraclePx: number;
}

export interface TradeTick {
  readonly px: number;
  readonly sz: number;
  readonly time: number;
  readonly side: "buy" | "sell";
  readonly hash: string | null;
  readonly tid: number | null;
}
