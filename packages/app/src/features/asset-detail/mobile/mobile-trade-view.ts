export const MOBILE_TRADE_VIEW_PARAM = "view";

export interface MobileTradeViewSpec {
  readonly id: "account" | "book" | "chart" | "market" | "picker";
  readonly pushed: boolean;
  readonly chromeHidden: boolean;
  readonly title: string;
}

export type MobileTradeView = MobileTradeViewSpec["id"];

const MOBILE_TRADE_VIEWS = [
  { id: "account", pushed: true, chromeHidden: true, title: "Account" },
  { id: "book", pushed: true, chromeHidden: true, title: "Order book" },
  { id: "chart", pushed: false, chromeHidden: true, title: "Chart" },
  { id: "market", pushed: true, chromeHidden: true, title: "Market info" },
  { id: "picker", pushed: true, chromeHidden: true, title: "Select market" },
] as const satisfies readonly MobileTradeViewSpec[];

export function resolveMobileTradeView(
  value: string | null | undefined,
): MobileTradeViewSpec | null {
  if (value === null || value === undefined) return null;
  return MOBILE_TRADE_VIEWS.find((view) => view.id === value) ?? null;
}
