import type { AggregatedMarket } from "@0xsignal/shared";
import { useMarketDataStore } from "@/stores/use-market-data-store";

/** A quote already in the store is fed by the active page subscription; don't double-register. */
export function shouldSubscribeAllMids(
  coin: string,
  allMids: Readonly<Record<string, number>> = useMarketDataStore.getState().allMids,
): boolean {
  return allMids[coin] === undefined;
}

export interface TradeDropdownProps {
  currentSymbol: string;
  logoUrl?: string | undefined;
  displaySymbol?: string | undefined;
  currentDisplayName?: string;
  onPrefetchMarkets?: () => void;
}

const CATEGORY_TABS = [
  { id: "all", label: "All" },
  { id: "perps", label: "Perps" },
  { id: "spot", label: "Spot" },
  { id: "crypto", label: "Crypto" },
  { id: "tradfi", label: "Tradfi" },
  { id: "hip3", label: "HIP-3" },
  { id: "trending", label: "Trending" },
  { id: "prelaunch", label: "Pre-launch" },
] as const;

export type CategoryTab = (typeof CATEGORY_TABS)[number]["id"];

export interface CategoryTabOption {
  readonly id: CategoryTab;
  readonly label: string;
}

export const CATEGORY_TAB_OPTIONS: readonly CategoryTabOption[] = CATEGORY_TABS.map(
  ({ id, label }) => ({ id, label }),
);

export const TAB_ORDER = CATEGORY_TAB_OPTIONS.map((option) => option.label);

export const TAB_TO_CATEGORY: Record<string, CategoryTab> = Object.fromEntries(
  CATEGORY_TAB_OPTIONS.map((option) => [option.label, option.id]),
);

type TradeAsset = AggregatedMarket;

const TRADFI_CATEGORIES = new Set(["stocks", "forex", "commodities", "indices"]);
const SEARCH_SEPARATORS = /[\s/:_-]+/g;

/** The API categorises pre-launch markets as "preipo"; the tab id stays "prelaunch". */
const API_CATEGORY_BY_TAB: Partial<Record<CategoryTab, string>> = { prelaunch: "preipo" };

/** Separators carry no meaning to a searching user: "PURR USDC" must find "PURR/USDC". */
export const normalizeSearch = (value: string): string =>
  value.toLowerCase().replaceAll(SEARCH_SEPARATORS, "");

export function matchesCategoryTab(
  asset: Pick<TradeAsset, "marketType" | "isHip3" | "category">,
  tab: CategoryTab,
): boolean {
  if (tab === "all" || tab === "trending") return true;
  if (tab === "perps") return asset.marketType === "perp";
  if (tab === "spot") return asset.marketType === "spot";
  if (tab === "tradfi") return TRADFI_CATEGORIES.has(asset.category);
  if (tab === "hip3") return asset.isHip3;
  return asset.category === (API_CATEGORY_BY_TAB[tab] ?? tab);
}
