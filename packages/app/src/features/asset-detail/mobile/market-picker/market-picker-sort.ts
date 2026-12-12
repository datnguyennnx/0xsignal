export interface MarketSort {
  readonly by: "name" | "change";
  readonly desc: boolean;
}

export const DEFAULT_MARKET_SORT: MarketSort = { by: "name", desc: false };
