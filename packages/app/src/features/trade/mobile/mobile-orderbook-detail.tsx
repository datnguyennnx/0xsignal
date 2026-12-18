import { memo, useCallback, useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, ExternalLink } from "lucide-react";
import { normalizeSymbol, type WsMarketSubscription } from "@0xsignal/shared";
import { cn } from "cn";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { MobileGlassIconButton } from "@/components/mobile/mobile-glass-icon-button";
import { ScrollEdge } from "@/components/surface/scroll-edge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { DisplayOrderbookLevel } from "@/core/utils/hyperliquid";
import { useTrades } from "@/stores/use-market-data-store";
import type { OrderbookView } from "@/stores/use-trade-ui-store";

import { useOptionalOrderFormController } from "../components/order-form-controller-context";
import type { OrderbookRowSelection } from "../components/orderbook-depth";
import { buildRowAriaLabel } from "../components/orderbook-row-label";
import { useOrderbookRows } from "../hooks/use-orderbook-rows";
import { useHyperliquidWs } from "../hooks/use-hyperliquid-ws";
import { useOrderbookWidget } from "../hooks/use-orderbook-widget";
import {
  depthPercent,
  visibleBookWindow,
  type BookSide,
  type OrderbookBook,
} from "../lib/orderbook-depth-model";
import type { TradeTick } from "../lib/trade-tick";
import { withDepthTransition } from "../utils/orderbook-depth-view";
import {
  BOOK_CELL_CLASS,
  BOOK_DIVIDER_CLASS,
  BOOK_EMPTY_HALF_CLASS,
  BOOK_GRID_CLASS,
  BOOK_ROW_HEIGHT_CLASS,
  BOOK_SIDE_CLASS,
  type BookCellRole,
} from "../utils/orderbook-table-classes";
import { TRADE_ROW_CLASS, buildTradeRows } from "../utils/orderbook-trades-view";
import { ROW_HEIGHT_CLASS, formatLevel } from "../utils/orderbook-utils";
import { getDepthStyle } from "../utils/orderbook-widget-shared";

import { MobileOrderbookRowSheet } from "./mobile-orderbook-row-sheet";
import { OrderEntrySheet } from "./order-entry-sheet";

/**
 * Both layouts draw the same symmetric rows; the value picks the host, not the widget. The chart
 * card drops the page header and sends a tapped row to order entry; the pushed page keeps its own
 * header and opens the row sheet instead.
 */
type MobileOrderbookDetailLayout = "default" | "symmetric";

interface MobileOrderbookDetailProps {
  readonly symbol: string;
  readonly onBack?: (() => void) | undefined;
  readonly layout?: MobileOrderbookDetailLayout;
}

const DETAIL_LEVELS = 20;
const MOBILE_TRADE_LIMIT = 50;

/**
 * The shared template keeps a gutter between every track, so its 1px divider sits inside a band
 * twice that gutter wide. Zeroing the column gap on the detail grids alone is what lets the two
 * halves meet on the hairline; the padding below puts the breathing room back inside each half.
 */
export const ZERO_GAP_CLASS = "gap-x-0!";
const DETAIL_GRID_CLASS = `${BOOK_GRID_CLASS} ${ZERO_GAP_CLASS}`;

// Digits hold a hair off the divider from their own padding, so truncating text never meets the
// line and the depth fill underneath is not clipped by a padded host.
const DETAIL_CELL_INSET: Record<BookCellRole, string> = {
  "bid-size": "pe-1",
  "bid-price": "px-1",
  "ask-price": "px-1",
  "ask-size": "ps-1",
};

const cellClass = (role: BookCellRole): string =>
  `${BOOK_CELL_CLASS[role]} ${DETAIL_CELL_INSET[role]}`;

function DetailPanel({
  symbol,
  onBack,
  layout,
  children,
}: {
  readonly symbol: string;
  readonly onBack?: (() => void) | undefined;
  readonly layout: MobileOrderbookDetailLayout;
  readonly children: ReactNode;
}) {
  return (
    <section
      data-orderbook-panel
      data-layout={layout === "symmetric" ? "symmetric" : "detail"}
      data-variant="flat"
      className="flex h-full min-h-0 flex-col overflow-hidden bg-transparent"
    >
      {layout !== "symmetric" && (
        <header className="flex shrink-0 items-center gap-1 px-2 py-1">
          {onBack !== undefined && (
            <MobileGlassIconButton
              label="Back"
              icon={ChevronLeft}
              size="primary"
              onClick={onBack}
            />
          )}
          <h2 className="min-w-0 truncate type-control font-semibold">
            {symbol.toUpperCase()} order book
          </h2>
        </header>
      )}
      {children}
    </section>
  );
}

function DetailTabs({
  value,
  onChange,
}: {
  readonly value: OrderbookView;
  readonly onChange: (view: OrderbookView) => void;
}) {
  return (
    <Tabs
      value={value}
      onValueChange={(next: unknown) => {
        if (next === "book" || next === "trades") onChange(next);
      }}
      className="shrink-0 px-2"
    >
      <TabsList variant="line" aria-label="Order book view" className="w-full">
        <TabsTrigger
          value="book"
          variant="text"
          className="flex-1 px-1 type-label tracking-(--tracking-label) border-b-0 data-active:border-b-transparent"
        >
          Book
        </TabsTrigger>
        <TabsTrigger
          value="trades"
          variant="text"
          className="flex-1 px-1 type-label tracking-(--tracking-label) border-b-0 data-active:border-b-transparent"
        >
          Trades
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

const DETAIL_SKELETON_CELL_CLASS: Record<BookCellRole, string> = {
  "bid-size": "w-2/3",
  "bid-price": "w-3/4 justify-self-end",
  "ask-price": "w-3/4",
  "ask-size": "w-2/3 justify-self-end",
};

function DetailSkeletonCell({ cellRole }: { readonly cellRole: BookCellRole }) {
  return (
    <Skeleton
      surface="flat"
      data-book-cell={cellRole}
      className={`${cellClass(cellRole)} h-2 rounded-chip ${DETAIL_SKELETON_CELL_CLASS[cellRole]}`}
    />
  );
}

function DetailSkeletonSide({ side }: { readonly side: BookSide }) {
  const roles: readonly [BookCellRole, BookCellRole] =
    side === "bid" ? ["bid-size", "bid-price"] : ["ask-price", "ask-size"];
  return (
    <div className={`${BOOK_SIDE_CLASS} ${BOOK_ROW_HEIGHT_CLASS}`}>
      <DetailSkeletonCell cellRole={roles[0]} />
      <DetailSkeletonCell cellRole={roles[1]} />
    </div>
  );
}

function DetailLoading() {
  return (
    <output
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading order book"
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div
        aria-hidden="true"
        data-orderbook-ratio
        className="flex shrink-0 items-center gap-2 px-2 py-1"
      >
        <Skeleton surface="flat" className="h-[1lh] w-14 type-label" />
        <Skeleton surface="flat" className="h-1 min-w-0 flex-1 rounded-full" />
        <Skeleton surface="flat" className="h-[1lh] w-14 type-label" />
      </div>

      <span data-orderbook-header className="sr-only">
        <span>Bids</span>
        <span>Asks</span>
      </span>

      <div className="flex min-h-0 flex-1 flex-col">
        <div
          aria-hidden="true"
          data-orderbook-columns
          className={`${DETAIL_GRID_CLASS} ${BOOK_ROW_HEIGHT_CLASS} shrink-0 type-label text-muted-foreground/70`}
        >
          <DetailSkeletonCell cellRole="bid-size" />
          <DetailSkeletonCell cellRole="bid-price" />
          <span className={BOOK_DIVIDER_CLASS} />
          <DetailSkeletonCell cellRole="ask-price" />
          <DetailSkeletonCell cellRole="ask-size" />
        </div>

        <div aria-hidden="true" className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {Array.from({ length: DETAIL_LEVELS }, (_, index) => (
            <div key={index} data-orderbook-pair className={`${DETAIL_GRID_CLASS} shrink-0`}>
              <DetailSkeletonSide side="bid" />
              <span className={BOOK_DIVIDER_CLASS} />
              <DetailSkeletonSide side="ask" />
            </div>
          ))}
        </div>
      </div>
    </output>
  );
}

function SymmetricBookSide({
  level,
  side,
  depthPercent: depth,
  nSigFigs,
  onRowActivate,
}: {
  readonly level: DisplayOrderbookLevel;
  readonly side: BookSide;
  readonly depthPercent: number;
  readonly nSigFigs: number;
  readonly onRowActivate: (row: OrderbookRowSelection) => void;
}) {
  const { price, size, total } = level;
  const formatted = useMemo(
    () => formatLevel(price, size, total, nSigFigs),
    [price, size, total, nSigFigs],
  );
  const depthStyle = useMemo(
    () =>
      withDepthTransition({
        ...getDepthStyle(depth, side),
        transformOrigin: side === "bid" ? "right center" : "left center",
      }),
    [depth, side],
  );
  const disabled = price <= 0;
  const sizeRole: BookCellRole = side === "bid" ? "bid-size" : "ask-size";
  const priceRole: BookCellRole = side === "bid" ? "bid-price" : "ask-price";

  const sizeCell = (
    <span data-book-cell={sizeRole} className={`${cellClass(sizeRole)} text-foreground`}>
      {formatted.formattedSize}
    </span>
  );
  const priceCell = (
    <span
      data-book-cell={priceRole}
      className={`${cellClass(priceRole)} ${
        side === "bid" ? "text-(--book-up-ink)" : "text-(--book-down-ink)"
      }`}
    >
      {formatted.formattedPrice}
    </span>
  );

  return (
    <button
      type="button"
      data-book-side={side}
      data-orderbook-row
      data-price={price}
      data-size={size}
      data-total={total}
      data-side={side}
      disabled={disabled}
      aria-label={buildRowAriaLabel(price, side, formatted)}
      aria-haspopup={onRowActivate === undefined ? undefined : "dialog"}
      onClick={
        disabled || onRowActivate === undefined
          ? undefined
          : (event) => {
              event.stopPropagation();
              onRowActivate({ side, price, size, total, depthPercent: depth });
            }
      }
      className={`${BOOK_SIDE_CLASS} relative isolate border-0 bg-transparent text-start select-none focus-inset hit-area ${BOOK_ROW_HEIGHT_CLASS} type-data`}
    >
      {!disabled && (
        <span
          aria-hidden="true"
          className={`absolute inset-y-0 -z-10 block opacity-(--depth-fill-opacity) ${
            side === "bid" ? "end-0 bg-trade-up" : "start-0 bg-trade-down"
          }`}
          style={depthStyle}
        />
      )}
      {side === "bid" ? (
        <>
          {sizeCell}
          {priceCell}
        </>
      ) : (
        <>
          {priceCell}
          {sizeCell}
        </>
      )}
    </button>
  );
}

function SymmetricBook({
  bids,
  asks,
  maxTotal,
  nSigFigs,
  onRowActivate,
}: {
  readonly bids: readonly DisplayOrderbookLevel[];
  readonly asks: readonly DisplayOrderbookLevel[];
  readonly maxTotal: number;
  readonly nSigFigs: number;
  readonly onRowActivate: (row: OrderbookRowSelection) => void;
}) {
  const pairCount = Math.max(bids.length, asks.length);
  const bidVolume = bids.reduce((sum, level) => sum + (level.price > 0 ? level.size : 0), 0);
  const askVolume = asks.reduce((sum, level) => sum + (level.price > 0 ? level.size : 0), 0);
  const volume = bidVolume + askVolume;
  const buyPercent = volume > 0 ? Math.round((bidVolume / volume) * 100) : 50;
  const sellPercent = 100 - buyPercent;

  return (
    <>
      <div
        data-orderbook-ratio
        // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- one graphic of two labelled fills; no native element carries it
        role="img"
        aria-label={`Buy ${buyPercent}%, sell ${sellPercent}% of visible book volume`}
        className="flex shrink-0 items-center gap-2 px-2 py-1"
      >
        <span className="type-label tabular-nums text-(--book-up-ink)">Buy {buyPercent}%</span>
        <span
          aria-hidden="true"
          className="flex h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-border"
        >
          <span className="h-full bg-trade-up" style={{ width: `${buyPercent}%` }} />
          <span className="h-full bg-trade-down" style={{ width: `${sellPercent}%` }} />
        </span>
        <span className="type-label tabular-nums text-(--book-down-ink)">{sellPercent}% Sell</span>
      </div>

      <span data-orderbook-header className="sr-only">
        <span>Bids</span>
        <span>Asks</span>
      </span>

      <div className="flex min-h-0 flex-1 flex-col">
        <div
          aria-hidden="true"
          data-orderbook-columns
          className={`${DETAIL_GRID_CLASS} ${BOOK_ROW_HEIGHT_CLASS} shrink-0 type-label text-muted-foreground/70`}
        >
          <span data-book-cell="bid-size" className={cellClass("bid-size")}>
            Size
          </span>
          <span data-book-cell="bid-price" className={cellClass("bid-price")}>
            Price
          </span>
          <span className={BOOK_DIVIDER_CLASS} />
          <span data-book-cell="ask-price" className={cellClass("ask-price")}>
            Price
          </span>
          <span data-book-cell="ask-size" className={cellClass("ask-size")}>
            Size
          </span>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {Array.from({ length: pairCount }, (_, index) => {
            const bid = bids[index];
            const ask = asks[index];
            return (
              <div key={index} data-orderbook-pair className={`${DETAIL_GRID_CLASS} shrink-0`}>
                {bid === undefined ? (
                  <span aria-hidden="true" className={BOOK_EMPTY_HALF_CLASS} />
                ) : (
                  <SymmetricBookSide
                    level={bid}
                    side="bid"
                    depthPercent={depthPercent(bid.total, maxTotal)}
                    nSigFigs={nSigFigs}
                    onRowActivate={onRowActivate}
                  />
                )}
                <span aria-hidden="true" className={BOOK_DIVIDER_CLASS} />
                {ask === undefined ? (
                  <span aria-hidden="true" className={BOOK_EMPTY_HALF_CLASS} />
                ) : (
                  <SymmetricBookSide
                    level={ask}
                    side="ask"
                    depthPercent={depthPercent(ask.total, maxTotal)}
                    nSigFigs={nSigFigs}
                    onRowActivate={onRowActivate}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

function DetailBook({
  orderbook,
  nSigFigs,
  onRowActivate,
}: {
  readonly orderbook: OrderbookBook;
  readonly nSigFigs: number;
  readonly onRowActivate: (row: OrderbookRowSelection) => void;
}) {
  const { asks, bids, maxTotal } = visibleBookWindow(orderbook, DETAIL_LEVELS, "base");

  return (
    <SymmetricBook
      bids={bids}
      asks={asks}
      maxTotal={maxTotal}
      nSigFigs={nSigFigs}
      onRowActivate={onRowActivate}
    />
  );
}

/**
 * The tape's own bounded window onto the feed: newest first, and never more than the fifty rows it
 * draws, so the component cannot hold an unbounded tape if the store's cap ever changes.
 */
function useNewestTrades(coin: string): readonly TradeTick[] {
  const trades = useTrades(coin);
  return useMemo(() => (trades ?? []).slice(0, MOBILE_TRADE_LIMIT), [trades]);
}

const MobileTrades = memo(function MobileTrades({
  symbol,
  displayNSigFigs,
  bounded,
}: {
  readonly symbol: string;
  readonly displayNSigFigs: number;
  readonly bounded: boolean;
}) {
  const coin = useMemo(() => normalizeSymbol(symbol), [symbol]);
  const baseSymbol = coin.toUpperCase();
  const ticks = useNewestTrades(coin);
  const { bodyRef, rowHeightPx } = useOrderbookRows();

  const subscription = useMemo<WsMarketSubscription>(
    () => ({ channel: "trades", symbol: coin }),
    [coin],
  );
  useHyperliquidWs({ subscription, enabled: coin !== "" });

  const rows = useMemo(
    () => buildTradeRows(ticks, baseSymbol, displayNSigFigs),
    [ticks, baseSymbol, displayNSigFigs],
  );

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col @container", bounded && "max-h-72")}>
      <div
        className={`${ROW_HEIGHT_CLASS} flex items-center px-2 type-label uppercase text-muted-foreground shrink-0`}
      >
        <span className="min-w-0 flex-1 truncate">Price</span>
        <span className="min-w-0 flex-1 truncate text-right">Size ({baseSymbol})</span>
        <span className="hidden min-w-0 flex-1 truncate text-right @min-[10rem]:block">Time</span>
      </div>

      <div ref={bodyRef} className="flex flex-1 min-h-0 flex-col overflow-y-auto">
        <ScrollEdge />
        {rows.length === 0 ? (
          <div
            className={`${ROW_HEIGHT_CLASS} flex items-center justify-center px-2 type-data text-muted-foreground shrink-0`}
            style={{ height: rowHeightPx }}
          >
            No trades yet
          </div>
        ) : (
          rows.map(({ key, view }) => (
            <div
              key={key}
              data-trade-row
              className={TRADE_ROW_CLASS}
              style={{ height: rowHeightPx }}
            >
              <span className={`min-w-0 flex-1 truncate ${view.sideClass}`}>{view.priceText}</span>
              <span className="min-w-0 flex-1 truncate text-right">{view.sizeText}</span>
              <span className="hidden flex-1 items-center justify-end gap-1 truncate text-muted-foreground @min-[10rem]:flex">
                {view.timeText}
                {view.link !== null && (
                  <a
                    href={view.link}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Open transaction: ${view.ariaLabel}`}
                    className="focus-inset rounded-chip hover:text-foreground"
                  >
                    <ExternalLink className="size-icon-sm" aria-hidden="true" />
                  </a>
                )}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
});

export function MobileOrderbookDetail({
  symbol,
  onBack,
  layout = "default",
}: MobileOrderbookDetailProps) {
  // The chart card starts on the book and owns its own switch; the persisted tape preference
  // belongs to the pushed detail, and inherited here it opens a tape inside an auto-height card.
  const [chartView, setChartView] = useState<OrderbookView>("book");
  const isSymmetric = layout === "symmetric";
  const widget = useOrderbookWidget(symbol, isSymmetric ? chartView : undefined);
  const controller = useOptionalOrderFormController();
  const orderEntry = layout === "symmetric" ? controller : null;
  const [selectedRow, setSelectedRow] = useState<OrderbookRowSelection | null>(null);

  const handleRowActivate = useCallback(
    (row: OrderbookRowSelection) => {
      if (orderEntry !== null) {
        orderEntry.setSide(row.side === "bid" ? "buy" : "sell");
        orderEntry.setOrderType("limit");
        orderEntry.setPrice(String(row.price));
        orderEntry.setPriceInvalid(false);
      }
      setSelectedRow(row);
    },
    [orderEntry],
  );

  const handleRowSheetOpenChange = useCallback((open: boolean) => {
    if (!open) setSelectedRow(null);
  }, []);

  const { orderbookView, setOrderbookView, displayNSigFigs } = widget;
  const handleViewChange = isSymmetric ? setChartView : setOrderbookView;

  const renderContent = () => {
    if (orderbookView === "trades") {
      return (
        <div className="flex min-h-0 flex-1 flex-col px-2 pb-2">
          <MobileTrades symbol={symbol} displayNSigFigs={displayNSigFigs} bounded={isSymmetric} />
        </div>
      );
    }
    if (widget.status === "error") {
      return (
        <div
          role="alert"
          className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-2"
        >
          <ErrorState
            title="Couldn't load order book"
            description={widget.description}
            retryAction={widget.retry}
            className="py-6"
          />
        </div>
      );
    }
    if (widget.status === "loading") return <DetailLoading />;
    if (widget.status === "empty") {
      return (
        <EmptyState title="No order book data" description="Waiting for the book to populate." />
      );
    }
    return (
      <DetailBook
        orderbook={widget.orderbook}
        nSigFigs={displayNSigFigs}
        onRowActivate={handleRowActivate}
      />
    );
  };

  return (
    <DetailPanel symbol={symbol} onBack={onBack} layout={layout}>
      <DetailTabs value={orderbookView} onChange={handleViewChange} />
      {renderContent()}
      {orderEntry === null ? (
        <MobileOrderbookRowSheet
          open={selectedRow !== null}
          onOpenChange={handleRowSheetOpenChange}
          symbol={symbol}
          row={selectedRow}
          nSigFigs={displayNSigFigs}
        />
      ) : (
        <OrderEntrySheet
          open={selectedRow !== null}
          onOpenChange={handleRowSheetOpenChange}
          {...(selectedRow === null
            ? {}
            : { initialSide: selectedRow.side === "bid" ? "buy" : "sell" })}
        />
      )}
    </DetailPanel>
  );
}
