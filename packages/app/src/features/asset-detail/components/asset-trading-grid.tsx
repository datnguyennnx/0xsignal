import {
  lazy,
  Suspense,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";

import { ErrorBoundary } from "@/components/error-boundary";
import { Region } from "@/components/region";
import { Surface } from "@/components/surface/surface";
import { Segmented, type SegmentedOption } from "@/components/ui/segmented";
import { WalletProvider } from "@/components/wallet-provider";
import { OrderbookWidget } from "@/features/trade/components/orderbook-widget";
import { PositionManagement } from "@/features/trade/components/position-management";
import { OrderForm } from "@/features/trade/components/order-form";
import { useHyperliquidMeta } from "@/features/trade/hooks/use-hyperliquid-meta";
import { preloadChartChunk } from "@/features/chart/lib/preload-chart";
import { AlertSheet } from "@/features/alerts/components/alert-sheet";
import { DashboardGrid } from "./dashboard-grid";
import { tradingLayoutAt, type TradingLayout } from "./module-grid";
import { useAlertLevels } from "../hooks/use-alert-levels";

const TradingChart = lazy(() => preloadChartChunk().then((m) => ({ default: m.TradingChart })));

type PanelVariant = "fill" | "flow";
type CompactView = "chart" | "book" | "trades";

const COMPACT_VIEW_OPTIONS: readonly SegmentedOption<CompactView>[] = [
  { value: "chart", label: "Chart" },
  { value: "book", label: "Book" },
  { value: "trades", label: "Trades" },
];

/** Viewport seed so the first commit paints a layout; the container refines it before paint. */
function seedLayout(): TradingLayout {
  if (typeof window === "undefined") return "compact";
  return tradingLayoutAt(window.innerWidth, window.innerWidth);
}

/**
 * Measures the container itself, since the layouts must never be mounted together. The
 * seeded layout keeps the first commit out of `null`, so no frame paints an empty grid.
 */
function useTradingLayout(ref: RefObject<HTMLDivElement | null>): TradingLayout {
  const [layout, setLayout] = useState<TradingLayout>(seedLayout);

  useLayoutEffect(() => {
    const element = ref.current;
    const observer = new ResizeObserver((entries) => {
      const entry = entries.at(-1);
      if (entry !== undefined) {
        setLayout(tradingLayoutAt(entry.contentRect.width, window.innerWidth));
      }
    });

    if (element === null) {
      setLayout(tradingLayoutAt(0, window.innerWidth));
    } else {
      // Read while the tree is still unrendered: `inline-size` containment means the
      // container's own width never depends on its children, so this is the settled width.
      setLayout(tradingLayoutAt(element.getBoundingClientRect().width, window.innerWidth));
      observer.observe(element);
    }

    return () => {
      observer.disconnect();
    };
  }, [ref]);

  return layout;
}

interface AssetTradingGridProps {
  readonly symbol: string;
  readonly interval: string;
  readonly onIntervalChange: (interval: string) => void;
  readonly markPrice: number;
}

export function AssetTradingGrid({
  symbol,
  interval,
  onIntervalChange,
  markPrice,
}: AssetTradingGridProps) {
  const chartSymbol = symbol.toUpperCase();
  const containerRef = useRef<HTMLDivElement>(null);
  const layout = useTradingLayout(containerRef);
  const { getAssetIndex, state: metaState, refetch: refetchMeta } = useHyperliquidMeta();
  const assetIndex = getAssetIndex(symbol);
  const [compactView, setCompactView] = useState<CompactView>("chart");

  // The chart is the primary alert entry point: a click carries its price here.
  const [alertPrice, setAlertPrice] = useState<number | null>(null);
  const [isAlertOpen, setIsAlertOpen] = useState(false);
  const { alertLevels, alertCount, ruleCount } = useAlertLevels(chartSymbol);

  const openAlertSheet = useCallback((price: number | null) => {
    setAlertPrice(price);
    setIsAlertOpen(true);
  }, []);

  // The route preloads the chart chunk, so the chunk boundary itself paints nothing;
  // the fallback plate holds the panel's box until the chart's own skeleton takes over.
  const chartPanel = (
    <Suspense
      fallback={
        <Surface
          surfaceRole="card"
          radius="panel"
          aria-hidden="true"
          className="h-full min-h-0 w-full"
        />
      }
    >
      <ErrorBoundary resetKey={chartSymbol}>
        <TradingChart
          key={chartSymbol}
          symbol={chartSymbol}
          interval={interval}
          onIntervalChange={onIntervalChange}
          onPriceClick={openAlertSheet}
          alertLevels={alertLevels}
          alertCount={alertCount}
          onOpenAlert={openAlertSheet}
        />
      </ErrorBoundary>
    </Suspense>
  );

  const orderbookPanel = (showViewSwitch: boolean, view?: "book" | "trades") => (
    <ErrorBoundary resetKey={symbol}>
      <OrderbookWidget key={symbol} symbol={symbol} showViewSwitch={showViewSwitch} view={view} />
    </ErrorBoundary>
  );

  const orderformPanel = (variant: PanelVariant) =>
    assetIndex === null ? (
      <ErrorBoundary resetKey={symbol}>
        <Surface surfaceRole="card" radius="panel" className="h-full min-h-0 flex flex-col p-panel">
          <Region
            state={
              metaState.status === "error"
                ? metaState
                : metaState.status === "loading" || metaState.status === "idle"
                  ? { status: "loading" }
                  : { status: "empty", reason: "no-results" }
            }
            label={`Order form for ${symbol}`}
            error={{
              title: `Trading isn't available for ${symbol}`,
              description: "Market metadata failed to load.",
              retry: () => {
                void refetchMeta();
              },
            }}
            empty={{
              title: "Trading isn't available",
              description: `No Hyperliquid asset index is known for ${symbol}.`,
            }}
          >
            {() => null}
          </Region>
        </Surface>
      </ErrorBoundary>
    ) : (
      <ErrorBoundary resetKey={symbol}>
        <WalletProvider>
          <OrderForm
            key={symbol}
            symbol={symbol}
            assetIndex={assetIndex}
            markPrice={markPrice}
            variant={variant}
          />
        </WalletProvider>
      </ErrorBoundary>
    );

  const positionsPanel = (variant: PanelVariant) => (
    <ErrorBoundary resetKey={symbol}>
      <WalletProvider>
        <PositionManagement variant={variant} />
      </WalletProvider>
    </ErrorBoundary>
  );

  return (
    <div ref={containerRef} className="container-query flex-1 min-h-0 flex flex-col">
      {layout === "wide" ? (
        /* ===== WIDE (container ≥ 80rem): layout-driven canvas =====
           Panels are absolutely placed inside a canvas whose height follows the row count,
           so the default row band fills the region and a bigger user layout grows the
           canvas (the page scrolls) instead of clipping a panel. Each panel still scrolls
           internally when its own content exceeds it. */
        <DashboardGrid>
          <div id="chart" className="h-full min-h-0 w-full min-w-0">
            {chartPanel}
          </div>
          <div id="orderbook" className="h-full min-h-0 w-full min-w-0">
            {orderbookPanel(true)}
          </div>
          <div id="orderform" className="h-full min-h-0 w-full min-w-0">
            {orderformPanel("fill")}
          </div>
          <div id="positions" className="h-full min-h-0 w-full min-w-0">
            {positionsPanel("fill")}
          </div>
        </DashboardGrid>
      ) : layout === "split" ? (
        /* ===== SPLIT (1024px ≤ viewport < 80rem): 2×2 Grid =====
           The 12/4 row band mirrors the engine split, and every cell can shrink so
           the page keeps the only scrollbar. */
        <div className="grid flex-1 min-h-0 grid-cols-[7fr_3fr] grid-rows-[minmax(0,3fr)_minmax(0,1fr)] gap-2">
          <div className="flex min-h-0 min-w-0 flex-col">{chartPanel}</div>

          <div className="flex min-h-0 min-w-0 flex-col">{orderbookPanel(true)}</div>

          {/* The cell is the region scroller; each child owns its own internals. */}
          <div className="flex min-h-0 min-w-0 flex-col overflow-y-auto panel-contain-layout">
            {positionsPanel("fill")}
          </div>

          <div className="flex min-h-0 min-w-0 flex-col panel-contain-layout">
            {orderformPanel("fill")}
          </div>
        </div>
      ) : (
        /* ===== COMPACT (viewport < 1024px): one column, one scroller =====
           Chart, book and trades share one stage so switching never reflows the page;
           the order form and the positions panel flow with the page below it. */
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <Segmented
            options={COMPACT_VIEW_OPTIONS}
            value={compactView}
            onValueChange={setCompactView}
            aria-label="Trade view"
            sizing="fill"
            className="shrink-0"
          />

          <div className="flex h-[clamp(18rem,52dvh,30rem)] min-w-0 shrink-0 flex-col">
            {compactView === "chart" ? chartPanel : orderbookPanel(false, compactView)}
          </div>

          <div className="flex min-w-0 flex-col">{orderformPanel("flow")}</div>

          <div className="flex min-w-0 flex-col">{positionsPanel("flow")}</div>
        </div>
      )}
      {isAlertOpen && (
        <AlertSheet
          open
          onOpenChange={(open) => {
            if (!open) {
              setIsAlertOpen(false);
              setAlertPrice(null);
            }
          }}
          defaultSymbol={chartSymbol}
          defaultPrice={alertPrice ?? undefined}
          variant="quick"
          ruleCount={ruleCount}
        />
      )}
    </div>
  );
}
