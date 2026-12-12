import type { MarketRowData } from "@/features/trade/lib/market-row-data";
import { matchesCategoryTab, type CategoryTab } from "@/features/trade/utils/trade-dropdown";

export interface MarketCategoryOption {
  readonly id: CategoryTab;
  readonly label: string;
}

const CATEGORY_OPTIONS: readonly MarketCategoryOption[] = [
  { id: "all", label: "All" },
  { id: "perps", label: "Perps" },
  { id: "spot", label: "Spot" },
  { id: "crypto", label: "Crypto" },
  { id: "tradfi", label: "Tradfi" },
  { id: "hip3", label: "HIP-3" },
  { id: "trending", label: "Trending" },
  { id: "prelaunch", label: "Pre-launch" },
];

export function availableMarketCategories(
  rows: readonly MarketRowData[],
): readonly MarketCategoryOption[] {
  return CATEGORY_OPTIONS.filter(
    (option) =>
      option.id === "all" ||
      option.id === "trending" ||
      rows.some((row) => row.isLive && matchesCategoryTab(row, option.id)),
  );
}
