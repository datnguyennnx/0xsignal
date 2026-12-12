import { cn } from "cn";

import type { CategoryTab } from "@/features/trade/utils/trade-dropdown";

import type { MarketCategoryOption } from "./market-picker-categories";

interface MarketCategoryTabsProps {
  readonly categories: readonly MarketCategoryOption[];
  readonly category: CategoryTab;
  readonly onCategoryChange: (category: CategoryTab) => void;
}

export function MarketCategoryTabs({
  categories,
  category,
  onCategoryChange,
}: MarketCategoryTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Market categories"
      className="scrollbar-none flex min-w-0 flex-1 items-center gap-2 overflow-x-auto"
    >
      {categories.map((option) => {
        const active = option.id === category;
        return (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-active={active ? "true" : "false"}
            onClick={() => {
              onCategoryChange(option.id);
            }}
            className={cn(
              "focus-ring press hit-area inline-flex h-(--control-h) shrink-0 items-center rounded-control px-3 type-data font-medium transition-colors",
              active
                ? "bg-(--state-selected-fill) text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
