import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import type { AggregatedMarket } from "@0xsignal/shared";
import { cn } from "cn";

import {
  MOBILE_SCROLL_PAD_CLASS,
  MOBILE_SCROLL_PAD_LEGACY_CLASS,
} from "@/components/mobile/mobile-page-frame";
import { Surface } from "@/components/surface/surface";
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

// Slots resolve the imported bindings at render time so test/module stubs stay live.
const AccountSections = memo(function AccountSections(
  props: ComponentProps<typeof MobileAccountSections>,
) {
  return <MobileAccountSections {...props} />;
});
const AccountDetail = memo(function AccountDetail(
  props: ComponentProps<typeof MobileAccountDetail>,
) {
  return <MobileAccountDetail {...props} />;
});
const OrderbookDetail = memo(function OrderbookDetail(
  props: ComponentProps<typeof MobileOrderbookDetail>,
) {
  return <MobileOrderbookDetail {...props} />;
});
const MarketInfo = memo(function MarketInfo(props: ComponentProps<typeof MobileMarketInfo>) {
  return <MobileMarketInfo {...props} />;
});
const MarketHeader = memo(function MarketHeader(props: ComponentProps<typeof MobileMarketHeader>) {
  return <MobileMarketHeader {...props} />;
});
const ChartDetail = memo(function ChartDetail(props: ComponentProps<typeof MobileChartDetail>) {
  return <MobileChartDetail {...props} />;
});

interface MobileAssetDetailProps {
  readonly asset: AssetViewModel;
  readonly symbol: string;
  readonly priceError?: boolean | undefined;
  readonly onRetryPrice?: (() => void) | undefined;
}

const isNonEmpty = (value: string | null | undefined): value is string =>
  typeof value === "string" && value !== "";

const ROOT_SCROLL_PADDING = `${MOBILE_SCROLL_PAD_CLASS} ${MOBILE_SCROLL_PAD_LEGACY_CLASS}`;
// This view hides the bottom nav, so the shell already pads the safe-area inset out of the scroll
// port; the tail only carries the page gutter plus the float inset as overscroll room.
const CHART_SCROLL_PADDING = "pb-[calc(var(--app-page-pad)+var(--float-inset))]";
const ROOT_HEADER_STACK_CLASS = "flex w-full min-w-0 shrink-0 flex-col gap-2";
// The scroll body is a flex column, so the hero must refuse to shrink or the book below it steals
// from the first viewport. Both header rows hug their content; only the chart takes the leftover.
const CHART_HERO_CLASS = cn(
  "grid h-[calc(100dvh-max(0.75rem,env(safe-area-inset-top))-env(safe-area-inset-bottom))]",
  "min-h-0 w-full min-w-0 shrink-0 grid-rows-[auto_auto_minmax(0,1fr)] gap-2",
);
const PUSHED_LAYER_BASE_CLASS =
  "absolute inset-0 flex min-h-0 flex-col overflow-hidden overscroll-contain";
const PUSHED_LAYER_CLASS = `${PUSHED_LAYER_BASE_CLASS} bg-(--surface-canvas)`;
const PICKER_PUSHED_LAYER_CLASS = `${PUSHED_LAYER_BASE_CLASS} -mx-[var(--app-page-pad)] -mt-[max(0.75rem,env(safe-area-inset-top))] bg-(--surface-canvas)`;

const TRADE_SPLIT_CLASS = "grid w-full min-w-0 grid-cols-[4fr_6fr] items-stretch gap-2";
const BOOK_CARD_CLASS = "relative flex min-w-0 flex-col rounded-control";
// In flow, so the book's own content sets the pair height: the row grows to fit ten levels a side
// and the form card stretches to match. An absolute body took its height from the form and clipped.
const BOOK_CARD_BODY_CLASS = "flex min-w-0 grow flex-col p-2";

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
  readonly onOpenAccount: (entry: MobileAccountEntry) => void;
  readonly onBack: () => void;
  readonly onOpenIndicators: () => void;
}

interface ScrollHeroProps {
  readonly view: MobileTradeView | null;
  readonly isPushed: boolean;
  readonly symbol: string;
  readonly displayName: string;
  readonly asset: AssetViewModel;
  readonly tradeAsset: AggregatedMarket | undefined;
  readonly priceError: boolean;
  readonly onRetryPrice: (() => void) | undefined;
  readonly chart: ReactNode;
  readonly onBack: () => void;
  readonly onOpenMarketPicker: () => void;
  readonly onOpenChartDetail: () => void;
  readonly onOpenIndicators: () => void;
}

function HeroHeader({
  view,
  isPushed,
  symbol,
  displayName,
  asset,
  tradeAsset,
  priceError,
  onRetryPrice,
  onBack,
  onOpenMarketPicker,
  onOpenChartDetail,
  onOpenIndicators,
}: Omit<ScrollHeroProps, "chart">) {
  if (view === "chart") {
    return (
      <ChartDetail
        key="chart-detail"
        symbol={symbol}
        displayName={displayName}
        isSpot={asset.isSpot}
        price={asset.price}
        tradeAsset={tradeAsset}
        priceError={priceError}
        onRetryPrice={onRetryPrice}
        onBack={onBack}
        onOpenMarketPicker={onOpenMarketPicker}
      />
    );
  }
  if (isPushed) return null;
  return (
    <MarketHeader
      key="market-header"
      symbol={symbol}
      displayName={displayName}
      isSpot={asset.isSpot}
      price={asset.price}
      tradeAsset={tradeAsset}
      priceError={priceError}
      onRetryPrice={onRetryPrice}
      onOpenMarketPicker={onOpenMarketPicker}
      onOpenIndicators={onOpenIndicators}
      onOpenChartDetail={onOpenChartDetail}
    />
  );
}

function ChartHost({
  view,
  chart,
}: {
  readonly view: MobileTradeView | null;
  readonly chart: ReactNode;
}) {
  return (
    <div
      key="chart-host"
      data-chart-host=""
      className={cn(
        "min-h-0 w-full min-w-0",
        view === "chart" ? "row-3 flex flex-col" : "flex shrink-0 flex-col",
      )}
    >
      {/* One parent across views keeps the chart runtime mounted; the chart view lays it in a card. */}
      <Surface
        key="chart-card"
        data-surface={view === "chart" ? undefined : "chart"}
        surfaceRole="card"
        className={cn("w-full min-w-0 p-2", view === "chart" && "flex h-full min-h-0 flex-col")}
      >
        {chart}
      </Surface>
    </div>
  );
}

function ScrollHero(props: ScrollHeroProps) {
  return (
    <div
      key="hero"
      data-chart-hero={props.view === "chart" ? "" : undefined}
      className={props.view === "chart" ? CHART_HERO_CLASS : ROOT_HEADER_STACK_CLASS}
    >
      <HeroHeader {...props} />
      <ChartHost view={props.view} chart={props.chart} />
    </div>
  );
}

interface RootTradeBodyProps {
  readonly symbol: string;
  readonly tradingAvailable: boolean;
  readonly onOpenBook: () => void;
  readonly onOpenAccount: (entry: MobileAccountEntry) => void;
}

function TradeCards({
  symbol,
  tradingAvailable,
  onOpenBook,
}: Omit<RootTradeBodyProps, "onOpenAccount">) {
  if (!tradingAvailable) {
    return (
      <Surface
        key="trade-form"
        data-surface="trade-form"
        surfaceRole="card"
        className="w-full min-w-0 p-2"
      >
        <p className="type-body text-muted-foreground">
          Trading isn&apos;t available for {symbol}.
        </p>
        <MobileQuickOrder data-testid="mobile-quick-order" />
      </Surface>
    );
  }
  return (
    <div key="trade-split" data-trade-split="orderbook-quick-order" className={TRADE_SPLIT_CLASS}>
      <Surface
        key="trade-book"
        data-surface="trade-book"
        surfaceRole="card"
        radius="control"
        className={BOOK_CARD_CLASS}
      >
        <div className={BOOK_CARD_BODY_CLASS}>
          <MobileOrderbook symbol={symbol} layout="compact" onOpenDetail={onOpenBook} />
        </div>
      </Surface>

      <Surface
        key="trade-form"
        data-surface="trade-form"
        surfaceRole="card"
        radius="control"
        className="min-w-0 rounded-control p-2"
      >
        <MobileQuickOrder data-testid="mobile-quick-order" />
      </Surface>
    </div>
  );
}

function RootTradeBody({
  symbol,
  tradingAvailable,
  onOpenBook,
  onOpenAccount,
}: RootTradeBodyProps) {
  return (
    <>
      <TradeCards symbol={symbol} tradingAvailable={tradingAvailable} onOpenBook={onOpenBook} />
      <div key="account" className="w-full min-w-0 shrink-0">
        <AccountSections onOpen={onOpenAccount} />
      </div>
      <div key="scroll-end" data-mobile-scroll-end="" aria-hidden="true" className="h-4 shrink-0" />
    </>
  );
}

interface ScrollMainProps extends RootTradeBodyProps {
  readonly view: MobileTradeView | null;
  readonly isPushed: boolean;
}

function ScrollMain({
  view,
  isPushed,
  symbol,
  tradingAvailable,
  onOpenBook,
  onOpenAccount,
}: ScrollMainProps) {
  if (view === "chart") {
    return (
      <Surface
        key="chart-trade"
        data-surface="chart-trade"
        surfaceRole="card"
        className="flex w-full min-w-0 shrink-0 flex-col p-2"
      >
        <OrderbookDetail key="chart-book" symbol={symbol} layout="symmetric" />
      </Surface>
    );
  }
  if (isPushed) return null;
  return (
    <RootTradeBody
      symbol={symbol}
      tradingAvailable={tradingAvailable}
      onOpenBook={onOpenBook}
      onOpenAccount={onOpenAccount}
    />
  );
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
  onOpenAccount,
  onBack,
  onOpenIndicators,
}: MobileTradeScrollBodyProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const openPicker = useCallback(() => {
    onOpenView("picker");
  }, [onOpenView]);
  const openChart = useCallback(() => {
    onOpenView("chart");
  }, [onOpenView]);
  const openBook = useCallback(() => {
    onOpenView("book");
  }, [onOpenView]);

  // A view swap reuses this one scroll owner, so an untouched offset opens the next card part-way
  // down the screen.
  useLayoutEffect(() => {
    if (scrollRef.current !== null) scrollRef.current.scrollTop = 0;
  }, [view]); // eslint-disable-line react/exhaustive-effect-dependencies -- the view swap is the reset signal, not a value the effect reads

  return (
    <div
      ref={scrollRef}
      data-mobile-scroll=""
      hidden={isPushed}
      style={isPushed ? { display: "none" } : undefined}
      className={cn(
        "flex min-h-0 min-w-0 w-full flex-1 flex-col gap-2 overflow-y-auto overscroll-contain",
        view === "chart" ? CHART_SCROLL_PADDING : ROOT_SCROLL_PADDING,
      )}
    >
      <ScrollHero
        view={view}
        isPushed={isPushed}
        symbol={symbol}
        displayName={displayName}
        asset={asset}
        tradeAsset={tradeAsset}
        priceError={priceError}
        onRetryPrice={onRetryPrice}
        chart={chart}
        onBack={onBack}
        onOpenMarketPicker={openPicker}
        onOpenChartDetail={openChart}
        onOpenIndicators={onOpenIndicators}
      />
      <ScrollMain
        view={view}
        isPushed={isPushed}
        symbol={symbol}
        tradingAvailable={tradingAvailable}
        onOpenBook={openBook}
        onOpenAccount={onOpenAccount}
      />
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
        <AccountDetail entry={accountEntry} readOnlyAddress={undefined} onBack={onBack} />
      )}
      {view === "book" && <OrderbookDetail symbol={symbol} onBack={onBack} />}
      {view === "market" && (
        <MarketInfo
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

  const openAccount = useCallback(
    (entry: MobileAccountEntry) => {
      setAccountEntry(entry);
      openView("account");
    },
    [openView],
  );

  const handleSelectMarket = useCallback(
    (selection: { rawCoin: string }) => {
      void navigate(`/trade/${selection.rawCoin}`, { replace: true });
    },
    [navigate],
  );

  const tradingAvailable = assetIndex !== null;
  const openIndicators = useCallback(() => {
    setIndicatorSheetOpen(true);
  }, []);

  const chart = (
    <MobileChartPanel
      key="chart"
      symbol={symbol}
      interval={interval}
      onIntervalChange={setChartInterval}
      mode={view === "chart" ? "detail" : "root"}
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
        onOpenAccount={openAccount}
        onBack={closeView}
        onOpenIndicators={openIndicators}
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
