import {
  useState,
  useMemo,
  useEffect,
  useCallback,
  useDeferredValue,
  startTransition,
} from "react";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { useTradeList } from "@/features/trade/hooks/use-trade-list";
import { useHyperliquidWs } from "@/features/trade/hooks/use-hyperliquid-ws";
import { useVisibleAssetCtx } from "@/features/trade/hooks/use-visible-asset-ctx";
import { useVisibleCoinWindow } from "@/features/trade/hooks/use-visible-coin-window";
import { reportAllMidsError } from "@/features/trade/hooks/use-all-mids";
import { buildMarketRows, selectMarketRows } from "@/features/trade/lib/market-row-data";
import { Surface } from "@/components/surface/surface";
import { overlayHost, overlayZ } from "@/components/ui/overlay-layer";
import {
  shouldSubscribeAllMids,
  type CategoryTab,
  type TradeDropdownProps,
} from "../utils/trade-dropdown";
import { TradeDropdownTrigger } from "./trade-dropdown-trigger";
import { TradeDropdownPanel } from "./trade-dropdown-panel";

const ALL_MIDS_SUBSCRIPTION = { channel: "allMids" as const } as const;

const TradeDropdownFn = ({
  currentSymbol,
  logoUrl,
  displaySymbol,
  currentDisplayName,
  onPrefetchMarkets,
}: TradeDropdownProps) => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [category, setCategory] = useState<CategoryTab>("all");
  const [sortBy, setSortBy] = useState<"name" | "change">("name");
  const [sortDesc, setSortDesc] = useState(false);
  const [subscribeAllMids, setSubscribeAllMids] = useState(false);
  const { data, state, refetch, error, dataUpdatedAt } = useTradeList(isOpen);

  useHyperliquidWs({
    subscription: subscribeAllMids ? ALL_MIDS_SUBSCRIPTION : null,
    enabled: subscribeAllMids,
    onError: reportAllMidsError,
  });

  useEffect(() => {
    if (!error) return;
    toast.error("Failed to load markets", {
      description: "Check your connection and try again.",
    });
  }, [error]);

  const displayLabel =
    currentDisplayName !== undefined && currentDisplayName !== ""
      ? currentDisplayName
      : displaySymbol !== undefined && displaySymbol !== ""
        ? displaySymbol
        : currentSymbol;
  const trades = data?.assets;

  // Built once per snapshot, never per keystroke: only the pipeline below touches it.
  const marketRows = useMemo(() => buildMarketRows(trades ?? []), [trades]);

  const rows = useMemo(() => {
    if (!isOpen) return [];
    return selectMarketRows(marketRows, category, deferredQuery, sortBy, sortDesc);
  }, [isOpen, marketRows, category, deferredQuery, sortBy, sortDesc]);

  const { onScroll, scrollRef, rowHeight, range, resetScroll, visibleCoins } =
    useVisibleCoinWindow(rows);

  useVisibleAssetCtx(visibleCoins);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (next) {
        setSubscribeAllMids(shouldSubscribeAllMids(currentSymbol));
        setIsOpen(true);
        return;
      }
      setSubscribeAllMids(false);
      resetScroll();
      setIsOpen(false);
      setQuery("");
    },
    [currentSymbol, resetScroll],
  );

  const handleSelect = useCallback(
    (asset: { rawCoin: string }) => {
      void navigate(`/trade/${asset.rawCoin}`);
      handleOpenChange(false);
    },
    [navigate, handleOpenChange],
  );

  const handleCategoryChange = useCallback((next: CategoryTab) => {
    startTransition(() => {
      setCategory(next);
    });
  }, []);

  const handleSort = useCallback(
    (field: "name" | "change") => {
      startTransition(() => {
        if (sortBy === field) {
          setSortDesc((prev) => !prev);
        } else {
          setSortBy(field);
          setSortDesc(true);
        }
      });
    },
    [sortBy],
  );

  return (
    <PopoverPrimitive.Root open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverPrimitive.Trigger
        render={
          <TradeDropdownTrigger
            displayLabel={displayLabel}
            displaySymbol={displaySymbol}
            logoUrl={logoUrl}
            onPrefetch={onPrefetchMarkets}
          />
        }
      />

      <PopoverPrimitive.Portal container={overlayHost()}>
        <PopoverPrimitive.Positioner
          align="start"
          side="bottom"
          sideOffset={8}
          collisionPadding={8}
          style={{ zIndex: overlayZ("popover") }}
        >
          <PopoverPrimitive.Popup
            data-slot="popover-content"
            initialFocus={false}
            render={
              <Surface
                surfaceRole="overlay"
                aria-label="Select market"
                tabIndex={-1}
                radius="overlay"
              />
            }
            className="flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-16px)] max-w-(--measure-page) flex-col overflow-hidden sm:w-[90vw] text-popover-foreground [--r-outer:var(--radius-overlay)] [--inset:var(--space-3)] [--r-inner:max(calc(var(--r-outer)_-_var(--inset)),var(--r-rect))]"
          >
            <TradeDropdownPanel
              query={query}
              onQueryChange={setQuery}
              category={category}
              onCategoryChange={handleCategoryChange}
              sortBy={sortBy}
              sortDesc={sortDesc}
              onSort={handleSort}
              rows={rows}
              currentSymbol={currentSymbol}
              dataVersion={dataUpdatedAt}
              state={state}
              onRetry={() => {
                void refetch();
              }}
              onSelect={handleSelect}
              onScroll={onScroll}
              scrollRef={scrollRef}
              rowHeight={rowHeight}
              range={range}
            />
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
};

export const TradeDropdown = TradeDropdownFn;
