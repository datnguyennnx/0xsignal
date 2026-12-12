import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import type { AggregatedMarket } from "@0xsignal/shared";
import { cn } from "cn";

import {
  MOBILE_SCROLL_PAD_CLASS,
  MOBILE_SCROLL_PAD_LEGACY_CLASS,
} from "@/components/mobile/mobile-page-frame";
import { Button } from "@/components/ui/button";
import { WalletProvider } from "@/components/wallet-provider";
import { DEFAULT_INTERVAL } from "@/features/chart/utils/constants";
import { OrderFormControllerProvider } from "@/features/trade/components/order-form-controller";
import { useHyperliquidMeta } from "@/features/trade/hooks/use-hyperliquid-meta";
import { useTradeAnnotation } from "@/features/trade/hooks/use-trade-annotation";
import { useTradeList } from "@/features/trade/hooks/use-trade-list";
import { MobileAccountDetail } from "@/features/trade/mobile/mobile-account-detail";
import { MobileOrderbook } from "@/features/trade/mobile/mobile-orderbook";
import { MobileOrderbookDetail } from "@/features/trade/mobile/mobile-orderbook-detail";
import { MobileAccountSections } from "@/features/trade/mobile/mobile-positions-panel";
import type { MobileAccountEntry } from "@/features/trade/mobile/mobile-positions-tabs";
import { MobileQuickOrder } from "@/features/trade/mobile/mobile-quick-order";
import { OrderEntrySheet } from "@/features/trade/mobile/order-entry-sheet";
import { useMobileChrome } from "@/layouts/mobile/mobile-shell";

import type { AssetViewModel } from "../components/asset-content";
import { resolveLivePrice } from "../components/market-header-values";
import { MobileChartDetail } from "./mobile-chart-detail";
import { MobileChartPanel } from "./mobile-chart-panel";
import { MobileMarketHeader } from "./mobile-market-header";
import { MobileMarketInfo } from "./mobile-market-info";
import { MobileMarketPickerPage } from "./mobile-market-picker-page";
import { useMobileEdgeSwipe } from "./mobile-trade-edge-swipe";
import {
  MOBILE_TRADE_VIEW_PARAM,
  resolveMobileTradeView,
  type MobileTradeView,
} from "./mobile-trade-view";

interface MobileAssetDetailProps {
  readonly asset: AssetViewModel;
  readonly symbol: string;
  readonly priceError?: boolean | undefined;
  readonly onRetryPrice?: (() => void) | undefined;
}

type EntrySide = "buy" | "sell";

const isNonEmpty = (value: string | null | undefined): value is string =>
  typeof value === "string" && value !== "";

const ROOT_SCROLL_PADDING = `${MOBILE_SCROLL_PAD_CLASS} ${MOBILE_SCROLL_PAD_LEGACY_CLASS}`;
const CHART_BAR_CLASS = cn(
  "sticky bottom-0 z-(--z-bar) grid min-h-(--action-h) grid-cols-2 gap-1 border-t border-border/60",
  "bg-(--surface-canvas) pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))]",
);
const PUSHED_LAYER_BASE_CLASS =
  "absolute inset-0 flex min-h-0 flex-col overflow-hidden overscroll-contain";
const PUSHED_LAYER_CLASS = `${PUSHED_LAYER_BASE_CLASS} bg-(--surface-canvas)`;
const PICKER_PUSHED_LAYER_CLASS = `${PUSHED_LAYER_BASE_CLASS} -mx-[var(--app-page-pad)] -mt-[max(0.75rem,env(safe-area-inset-top))]`;

interface MobileTradeScrollBodyProps {
  readonly view: MobileTradeView | null;
  readonly isPushed: boolean;
  readonly symbol: string;
  readonly displayName: string;
  readonly asset: AssetViewModel;
  readonly tradeAsset: AggregatedMarket | undefined;
  readonly priceError: boolean;
  readonly onRetryPrice: (() => void) | undefined;
  readonly chart: ReactNode;
  readonly tradingAvailable: boolean;
  readonly onOpenView: (view: MobileTradeView) => void;
  readonly onOpenEntry: (side: EntrySide) => void;
  readonly onOpenAccount: (entry: MobileAccountEntry) => void;
  readonly onBack: () => void;
  readonly onOpenIndicators: () => void;
  readonly onOpenMenu: () => void;
}

function MobileTradeScrollBody({
  view,
  isPushed,
  symbol,
  displayName,
  asset,
  tradeAsset,
  priceError,
  onRetryPrice,
  chart,
  tradingAvailable,
  onOpenView,
  onOpenEntry,
  onOpenAccount,
  onBack,
  onOpenIndicators,
  onOpenMenu,
}: MobileTradeScrollBodyProps) {
  return (
    <div
      data-mobile-scroll=""
      hidden={isPushed}
      style={isPushed ? { display: "none" } : undefined}
      className={cn(
        "flex min-h-0 min-w-0 w-full flex-1 flex-col gap-3 overflow-y-auto overscroll-contain",
        view === "chart" ? "pb-0" : ROOT_SCROLL_PADDING,
      )}
    >
      {view === "chart" ? (
        <MobileChartDetail
          key="chart-detail"
          symbol={symbol}
          displayName={displayName}
          isSpot={asset.isSpot}
          price={asset.price}
          tradeAsset={tradeAsset}
          priceError={priceError}
          onRetryPrice={onRetryPrice}
          onBack={onBack}
          onOpenMarketPicker={() => {
            onOpenView("picker");
          }}
          onOpenMenu={onOpenMenu}
        />
      ) : (
        <MobileMarketHeader
          key="market-header"
          symbol={symbol}
          displayName={displayName}
          isSpot={asset.isSpot}
          price={asset.price}
          tradeAsset={tradeAsset}
          priceError={priceError}
          onRetryPrice={onRetryPrice}
          onOpenMarketPicker={() => {
            onOpenView("picker");
          }}
          onOpenIndicators={onOpenIndicators}
          onOpenChartDetail={() => {
            onOpenView("chart");
          }}
        />
      )}

      <div
        key="chart-host"
        data-chart-host=""
        className={cn(
          "min-h-0 w-full min-w-0",
          view === "chart" ? "flex flex-col" : "flex shrink-0 flex-col",
        )}
      >
        {chart}
      </div>

      {view === "chart" ? (
        <>
          <MobileOrderbookDetail key="chart-book" symbol={symbol} />

          {tradingAvailable && (
            <section
              key="chart-bar"
              aria-label="Quick order"
              data-testid="chart-focus-quick-bar"
              className={CHART_BAR_CLASS}
            >
              <Button
                type="button"
                variant="outline"
                className="text-gain"
                onClick={() => {
                  onOpenEntry("buy");
                }}
              >
                Buy
              </Button>
              <Button
                type="button"
                variant="outline"
                className="text-loss"
                onClick={() => {
                  onOpenEntry("sell");
                }}
              >
                Sell
              </Button>
            </section>
          )}
        </>
      ) : (
        <>
          <div
            key="split"
            data-trade-split="orderbook-quick-order"
            className="grid w-full min-w-0 shrink-0 grid-cols-[46fr_54fr] items-start gap-3"
          >
            {tradingAvailable ? (
              <>
                <div className="min-w-0">
                  <MobileOrderbook
                    symbol={symbol}
                    layout="compact"
                    onOpenDetail={() => {
                      onOpenView("book");
                    }}
                  />
                </div>
                <div className="min-w-0">
                  <MobileQuickOrder data-testid="mobile-quick-order" />
                </div>
              </>
            ) : (
              <p className="col-span-full type-body text-muted-foreground">
                Trading isn&apos;t available for {symbol}.
              </p>
            )}
          </div>

          {!isPushed && (
            <div key="account" className="w-full min-w-0 shrink-0">
              <MobileAccountSections onOpen={onOpenAccount} />
            </div>
          )}

          <div
            key="scroll-end"
            data-mobile-scroll-end=""
            aria-hidden="true"
            className="h-4 shrink-0"
          />
        </>
      )}
    </div>
  );
}

interface MobilePushedViewProps {
  readonly view: MobileTradeView | null;
  readonly isPicker: boolean;
  readonly accountEntry: MobileAccountEntry;
  readonly symbol: string;
  readonly displayName: string;
  readonly asset: AssetViewModel;
  readonly tradeAsset: AggregatedMarket | undefined;
  readonly onBack: () => void;
  readonly onSelectMarket: (selection: { rawCoin: string }) => void;
}

function MobilePushedView({
  view,
  isPicker,
  accountEntry,
  symbol,
  displayName,
  asset,
  tradeAsset,
  onBack,
  onSelectMarket,
}: MobilePushedViewProps) {
  return (
    <div
      data-mobile-scroll-pushed=""
      data-view={view}
      className={isPicker ? PICKER_PUSHED_LAYER_CLASS : PUSHED_LAYER_CLASS}
    >
      {view === "account" && (
        <MobileAccountDetail entry={accountEntry} readOnlyAddress={undefined} onBack={onBack} />
      )}
      {view === "book" && <MobileOrderbookDetail symbol={symbol} onBack={onBack} />}
      {view === "market" && (
        <MobileMarketInfo
          symbol={symbol}
          displayName={displayName}
          isSpot={asset.isSpot}
          price={asset.price}
          tradeAsset={tradeAsset}
          onBack={onBack}
        />
      )}
      {view === "picker" && (
        <MobileMarketPickerPage currentSymbol={symbol} onBack={onBack} onSelect={onSelectMarket} />
      )}
    </div>
  );
}

export function MobileAssetDetail({
  asset,
  symbol,
  priceError = false,
  onRetryPrice,
}: MobileAssetDetailProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const viewSpec = resolveMobileTradeView(searchParams.get(MOBILE_TRADE_VIEW_PARAM));
  const view = viewSpec?.id ?? null;
  const isPushed = viewSpec?.pushed === true;
  const isPicker = viewSpec?.id === "picker";
  const mode = viewSpec === null ? "unified" : viewSpec.id === "chart" ? "focus" : viewSpec.id;

  const [interval, setChartInterval] = useState<string>(DEFAULT_INTERVAL);
  const [indicatorSheetOpen, setIndicatorSheetOpen] = useState(false);
  const [accountEntry, setAccountEntry] = useState<MobileAccountEntry>("open-orders");
  const [entrySide, setEntrySide] = useState<EntrySide | null>(null);
  const { setHidden } = useMobileChrome();

  useEffect(() => {
    setHidden(viewSpec?.chromeHidden === true);
    return () => {
      setHidden(false);
    };
  }, [viewSpec, setHidden]);

  const openView = useCallback(
    (next: MobileTradeView) => {
      const params = new URLSearchParams(location.search);
      params.set(MOBILE_TRADE_VIEW_PARAM, next);
      void navigate({ search: `?${params.toString()}` });
    },
    [location.search, navigate],
  );

  const dismissOpenOverlay = useCallback((): boolean => {
    if (document.querySelector('dialog[open], [role="dialog"]') === null) return false;
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
    return true;
  }, []);

  const closeView = useCallback(() => {
    if (dismissOpenOverlay()) return;
    if (location.key === "default") {
      void navigate({ search: "" }, { replace: true });
      return;
    }
    void navigate(-1);
  }, [dismissOpenOverlay, location.key, navigate]);

  useMobileEdgeSwipe(viewSpec !== null, closeView);

  const { data: tradeList } = useTradeList();
  const { data: annotation } = useTradeAnnotation(asset.isSpot ? "" : symbol);
  const { getAssetIndex } = useHyperliquidMeta();
  const assetIndex = getAssetIndex(symbol);

  const tradeAsset = useMemo(
    () => tradeList?.assets.find((item) => item.rawCoin.toLowerCase() === symbol.toLowerCase()),
    [tradeList, symbol],
  );
  const displayName = isNonEmpty(annotation?.displayName)
    ? annotation.displayName
    : symbol.toUpperCase();
  const markPrice = useMemo(
    () => resolveLivePrice({ quote: asset.price.quote }) ?? 0,
    [asset.price.quote],
  );

  const openEntry = useCallback((side: EntrySide) => {
    setEntrySide(side);
  }, []);

  const openMenu = useCallback(() => {
    window.dispatchEvent(new Event("mobile:menu-open"));
  }, []);

  const openAccount = useCallback(
    (entry: MobileAccountEntry) => {
      setAccountEntry(entry);
      openView("account");
    },
    [openView],
  );

  const handleEntryOpenChange = useCallback((open: boolean) => {
    if (!open) setEntrySide(null);
  }, []);

  const handleSelectMarket = useCallback(
    (selection: { rawCoin: string }) => {
      void navigate(`/trade/${selection.rawCoin}`);
    },
    [navigate],
  );

  const tradingAvailable = assetIndex !== null;

  const chart = (
    <MobileChartPanel
      key="chart"
      symbol={symbol}
      interval={interval}
      onIntervalChange={setChartInterval}
      mode={view === "chart" ? "detail" : "root"}
      {...(view === "chart"
        ? {}
        : {
            onOpenDetail: () => {
              openView("chart");
            },
          })}
      indicatorSheetOpen={indicatorSheetOpen}
      onIndicatorSheetOpenChange={setIndicatorSheetOpen}
    />
  );

  const shell = (
    <div
      data-testid="mobile-trade-screen"
      data-mode={mode}
      className="relative flex min-h-0 min-w-0 flex-1 flex-col"
    >
      <MobileTradeScrollBody
        view={view}
        isPushed={isPushed}
        symbol={symbol}
        displayName={displayName}
        asset={asset}
        tradeAsset={tradeAsset}
        priceError={priceError}
        onRetryPrice={onRetryPrice}
        chart={chart}
        tradingAvailable={tradingAvailable}
        onOpenView={openView}
        onOpenEntry={openEntry}
        onOpenAccount={openAccount}
        onBack={closeView}
        onOpenIndicators={() => {
          setIndicatorSheetOpen(true);
        }}
        onOpenMenu={openMenu}
      />

      {isPushed && (
        <MobilePushedView
          view={view}
          isPicker={isPicker}
          accountEntry={accountEntry}
          symbol={symbol}
          displayName={displayName}
          asset={asset}
          tradeAsset={tradeAsset}
          onBack={closeView}
          onSelectMarket={handleSelectMarket}
        />
      )}

      <OrderEntrySheet
        open={entrySide !== null}
        onOpenChange={handleEntryOpenChange}
        {...(entrySide === null ? {} : { initialSide: entrySide })}
      />
    </div>
  );

  return (
    <WalletProvider>
      <OrderFormControllerProvider
        symbol={symbol}
        assetIndex={assetIndex ?? 0}
        markPrice={markPrice}
      >
        {shell}
      </OrderFormControllerProvider>
    </WalletProvider>
  );
}
