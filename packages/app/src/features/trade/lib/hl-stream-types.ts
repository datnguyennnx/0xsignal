import type { DirectHandle } from "./direct-stream-failure";
import type { DirectCandleParams, DirectL2BookParams, DirectTradesParams } from "./hl-wire";

/** The upstream transport the stream drives; the Hyperliquid socket implements it. */
export interface DirectMarketSink {
  allMids(
    listener: (event: unknown) => void,
    onError: (error: Error) => void,
  ): Promise<DirectHandle>;
  l2Book(
    params: DirectL2BookParams,
    listener: (event: unknown) => void,
    onError: (error: Error) => void,
  ): Promise<DirectHandle>;
  candle(
    params: DirectCandleParams,
    listener: (event: unknown) => void,
    onError: (error: Error) => void,
  ): Promise<DirectHandle>;
  trades(
    params: DirectTradesParams,
    listener: (event: unknown) => void,
    onError: (error: Error) => void,
  ): Promise<DirectHandle>;
}

/** Built lazily by the composition layer so the stream never names a socket. */
export type DirectMarketSinkFactory = () => DirectMarketSink;
