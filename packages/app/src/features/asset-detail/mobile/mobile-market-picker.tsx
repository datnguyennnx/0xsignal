import { startTransition, useMemo, useState } from "react";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { ResponsiveOverlay } from "@/components/overlays/responsive-overlay";
import { MarketRow } from "@/features/trade/components/market-row";
import { MarketHeader } from "@/features/trade/components/trade-dropdown.columns";
import { TradeSearch, TradeTabs } from "@/features/trade/components/trade-dropdown-panel-parts";
import { useTradeList } from "@/features/trade/hooks/use-trade-list";
import { buildMarketRows, selectMarketRows } from "@/features/trade/lib/market-row-data";
import type { CategoryTab } from "@/features/trade/utils/trade-dropdown";
import { getColumns } from "@/features/trade/utils/trade-dropdown-columns";

interface MobileMarketPickerProps {
  readonly open: boolean;
  readonly currentSymbol: string;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSelect: (asset: { rawCoin: string }) => void;
}

const DEFAULT_CATEGORY: CategoryTab = "all";
const DEFAULT_SORT: "name" | "change" = "name";

export function MobileMarketPicker({
  open,
  currentSymbol,
  onOpenChange,
  onSelect,
}: MobileMarketPickerProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryTab>(DEFAULT_CATEGORY);
  const [sortBy, setSortBy] = useState<"name" | "change">(DEFAULT_SORT);
  const [sortDesc, setSortDesc] = useState(false);
  const { data, state, refetch, dataUpdatedAt } = useTradeList(open);

  const trades = data?.assets;
  const marketRows = useMemo(() => buildMarketRows(trades ?? []), [trades]);
  const rows = useMemo(
    () => (open ? selectMarketRows(marketRows, category, query, sortBy, sortDesc) : []),
    [open, marketRows, category, query, sortBy, sortDesc],
  );
  const columns = getColumns(category);
  const activeCoin = currentSymbol.toLowerCase();

  const handleOpenChange = (next: boolean): void => {
    if (!next) {
      setQuery("");
      setCategory(DEFAULT_CATEGORY);
      setSortBy(DEFAULT_SORT);
      setSortDesc(false);
    }
    onOpenChange(next);
  };

  const handleCategoryChange = (next: CategoryTab): void => {
    startTransition(() => {
      setCategory(next);
    });
  };

  const handleSort = (field: "name" | "change"): void => {
    startTransition(() => {
      if (sortBy === field) {
        setSortDesc((current) => !current);
        return;
      }
      setSortBy(field);
      setSortDesc(true);
    });
  };

  const handleSelect = (asset: { rawCoin: string }): void => {
    onSelect(asset);
    handleOpenChange(false);
  };

  const isLoading = state.status === "loading" || state.status === "idle";

  return (
    <ResponsiveOverlay
      overlayRole="search-picker"
      open={open}
      onOpenChange={handleOpenChange}
      title="Select market"
    >
      <div className="flex min-h-0 flex-col">
        <TradeSearch
          query={query}
          onQueryChange={setQuery}
          onClear={() => {
            setQuery("");
          }}
        />
        <TradeTabs category={category} onCategoryChange={handleCategoryChange} />

        <div className="table-head shrink-0">
          <MarketHeader columns={columns} sortBy={sortBy} sortDesc={sortDesc} onSort={handleSort} />
        </div>

        {state.status === "error" ? (
          <ErrorState
            title="Unable to load markets"
            retryAction={() => {
              void refetch();
            }}
          />
        ) : state.status !== "loading" && state.status !== "idle" && rows.length === 0 ? (
          <EmptyState
            title={query === "" ? "No markets found" : "No results"}
            description={
              query === ""
                ? "No markets are available in this category."
                : "Try a different search or filter."
            }
          />
        ) : null}

        {!isLoading && state.status !== "error" && rows.length > 0 && (
          <div className="flex min-h-0 flex-col overflow-y-auto overscroll-contain">
            {rows.map((row) => {
              const isActive = row.rawCoin.toLowerCase() === activeCoin;
              return (
                <button
                  key={row.key}
                  type="button"
                  data-market-row={row.rawCoin}
                  data-active={isActive ? "true" : "false"}
                  aria-current={isActive ? "true" : undefined}
                  onClick={() => {
                    handleSelect(row);
                  }}
                  className="w-full cursor-pointer select-none text-left transition-colors tap-highlight data-[active=false]:hover:bg-(--control-hover-bg)"
                >
                  <MarketRow row={row} columns={columns} version={dataUpdatedAt} />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </ResponsiveOverlay>
  );
}
