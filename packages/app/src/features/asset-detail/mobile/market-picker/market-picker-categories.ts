import type { MarketRowData } from "@/features/trade/lib/market-row-data";
import {
  CATEGORY_TAB_OPTIONS,
  matchesCategoryTab,
  type CategoryTabOption,
} from "@/features/trade/utils/trade-dropdown";

export type MarketCategoryOption = CategoryTabOption;

export function availableMarketCategories(
  rows: readonly MarketRowData[],
): readonly MarketCategoryOption[] {
  return CATEGORY_TAB_OPTIONS.filter(
    (option) =>
      option.id === "all" ||
      option.id === "trending" ||
      rows.some((row) => row.isLive && matchesCategoryTab(row, option.id)),
  );
}
