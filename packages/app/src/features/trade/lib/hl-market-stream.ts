import {
  createBrowserMarketStreamClient as createStreamClient,
  type BrowserMarketStreamClient,
  type BrowserMarketStreamOptions,
} from "./hl-stream";
import { createHyperliquidSink } from "./hyperliquid-sink";

export {
  createDirectMarketStream,
  resolveHlCoin,
  setCoinIndexLoader,
  useMarketStreamStatus,
} from "./hl-stream";
export type { DirectMarketSink } from "./hl-stream-types";
export type { MarketStreamCallbacks } from "./direct-stream-failure";
export { toMarketFrame } from "./hl-wire";

/** The browser client with the Hyperliquid socket wired in as its direct sink. */
export const createBrowserMarketStreamClient = (
  options: BrowserMarketStreamOptions = {},
): BrowserMarketStreamClient =>
  createStreamClient({ sinkFactory: createHyperliquidSink, ...options });
