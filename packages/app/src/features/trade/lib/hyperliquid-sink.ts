import { WS_MAINNET_URL, WsClient } from "@0xsignal/sdk-hyperliquid";
import type { WsActiveAssetCtx, WsTrade } from "@0xsignal/sdk-hyperliquid/subscription";
import type { DirectMarketSink } from "./hl-stream-types";
import type { DirectHandle } from "./direct-stream-failure";
import { createBookStream } from "./l2-book-stream";

type SdkHandle = ReturnType<WsClient["subscribe"]>;

const onErrorOption = (onError: (error: Error) => void) => ({
  onError: (error: unknown) => {
    onError(error instanceof Error ? error : new Error(String(error)));
  },
});

const toHandle = (handle: SdkHandle): DirectHandle => ({
  unsubscribe: () => handle.unsubscribeAsync(),
});

// Browser-direct market data; the backend hub is the fallback.
let marketClient: WsClient | null = null;

const sharedMarketClient = (): WsClient =>
  (marketClient ??= new WsClient({ url: WS_MAINNET_URL, shouldReconnect: true }));

export function subscribeAssetCtx(
  coin: string,
  listener: (ctx: WsActiveAssetCtx["ctx"]) => void,
  onError?: (error: unknown) => void,
): () => void {
  const handle = sharedMarketClient().subscribe(
    { type: "activeAssetCtx", coin },
    (payload: WsActiveAssetCtx) => {
      listener(payload.ctx);
    },
    { onError: (error) => onError?.(error) },
  );
  return () => {
    handle.unsubscribe();
  };
}

function subscribeTrades(
  coin: string,
  listener: (trades: readonly WsTrade[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  const handle = sharedMarketClient().subscribe(
    { type: "trades", coin },
    (payload: readonly WsTrade[]) => {
      listener(payload);
    },
    { onError: (error) => onError?.(error) },
  );
  return () => {
    handle.unsubscribe();
  };
}

type HyperliquidSink = DirectMarketSink & {
  subscribeAssetCtx: typeof subscribeAssetCtx;
};

export function createHyperliquidSink(): HyperliquidSink {
  const client = sharedMarketClient();
  // Both book legs share the sink's one socket: a coin never costs two.
  const books = createBookStream({ url: WS_MAINNET_URL, client });

  return {
    allMids: (listener, onError) =>
      Promise.resolve().then(() =>
        toHandle(client.subscribe({ type: "allMids" }, listener, onErrorOption(onError))),
      ),
    l2Book: (params, listener, onError) => {
      const handle = books.subscribe(params, listener, onError);
      return Promise.resolve({
        unsubscribe: () => {
          handle.unsubscribe();
          return Promise.resolve();
        },
      });
    },
    candle: (params, listener, onError) =>
      Promise.resolve().then(() =>
        toHandle(
          client.subscribe(
            { type: "candle", coin: params.coin, interval: params.interval },
            listener,
            onErrorOption(onError),
          ),
        ),
      ),
    trades: (params, listener, onError) =>
      Promise.resolve().then(() => {
        const unsubscribe = subscribeTrades(
          params.coin,
          (trades) => {
            listener(trades);
          },
          onErrorOption(onError).onError,
        );
        return {
          unsubscribe: () => {
            unsubscribe();
            return Promise.resolve();
          },
        };
      }),
    subscribeAssetCtx,
  };
}
