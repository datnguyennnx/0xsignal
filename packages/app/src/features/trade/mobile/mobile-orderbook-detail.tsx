import { useCallback, useState, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatPriceWithNSigFigs, formatSignedPercent } from "@/core/utils/formatters";
import type { DisplayOrderbookLevel } from "@/core/utils/hyperliquid";
import type { OrderbookView } from "@/stores/use-trade-ui-store";

import type { OrderbookRowSelection } from "../components/orderbook-depth";
import { OrderbookTrades } from "../components/orderbook-trades";
import { useOrderbookWidget } from "../hooks/use-orderbook-widget";
import {
  bookSpread,
  depthPercent,
  orderbookMid,
  visibleBookWindow,
  type OrderbookBook,
} from "../lib/orderbook-depth-model";

import { BOOK_ROW_HEIGHT_CLASS, MobileBookColumnHeader, MobileBookRow } from "./mobile-orderbook";
import { MobileOrderbookRowSheet } from "./mobile-orderbook-row-sheet";

interface MobileOrderbookDetailProps {
  readonly symbol: string;
  readonly onBack?: (() => void) | undefined;
}

const DETAIL_LEVELS = 20;
const DETAIL_SKELETON_ROWS = 12;

function DetailPanel({
  symbol,
  onBack,
  children,
}: {
  readonly symbol: string;
  readonly onBack?: (() => void) | undefined;
  readonly children: ReactNode;
}) {
  return (
    <section
      data-orderbook-panel
      data-layout="detail"
      data-variant="flat"
      className="flex h-full min-h-0 flex-col overflow-hidden bg-transparent"
    >
      <header className="flex shrink-0 items-center gap-1 border-b border-border/40 px-2 py-1">
        {onBack !== undefined && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="hit-area -ml-1 flex size-8 shrink-0 items-center justify-center text-foreground focus-inset press"
          >
            <ChevronLeft className="size-icon" aria-hidden="true" />
          </button>
        )}
        <h2 className="min-w-0 truncate type-control font-semibold">
          {symbol.toUpperCase()} order book
        </h2>
      </header>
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
          className="flex-1 px-1 type-label tracking-(--tracking-label)"
        >
          Book
        </TabsTrigger>
        <TabsTrigger
          value="trades"
          variant="text"
          className="flex-1 px-1 type-label tracking-(--tracking-label)"
        >
          Trades
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

function DetailLoading() {
  return (
    <output
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading order book"
      className="flex min-h-0 flex-1 flex-col gap-1 overflow-hidden p-2"
    >
      {Array.from({ length: DETAIL_SKELETON_ROWS }, (_, index) => (
        <div key={index} className={`flex items-center gap-1 ${BOOK_ROW_HEIGHT_CLASS}`}>
          <Skeleton className="h-2 flex-1" />
          <Skeleton className="h-2 flex-1" />
          <Skeleton className="h-2 flex-1" />
        </div>
      ))}
    </output>
  );
}

function DetailSide({
  side,
  levels,
  maxTotal,
  nSigFigs,
  onRowActivate,
}: {
  readonly side: "ask" | "bid";
  readonly levels: readonly DisplayOrderbookLevel[];
  readonly maxTotal: number;
  readonly nSigFigs: number;
  readonly onRowActivate: (row: OrderbookRowSelection) => void;
}) {
  return (
    <section
      aria-label={side === "ask" ? "Asks" : "Bids"}
      data-book-side={side}
      className={
        side === "ask"
          ? "row-start-1 flex min-h-0 flex-col border-b border-border/40 @min-[30rem]:col-start-2 @min-[30rem]:row-start-1 @min-[30rem]:border-b-0 @min-[30rem]:border-l"
          : "row-start-2 flex min-h-0 flex-col @min-[30rem]:col-start-1 @min-[30rem]:row-start-1"
      }
    >
      <MobileBookColumnHeader showTotal />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {levels.map((level, index) => (
          <MobileBookRow
            key={`${side}-${level.price}`}
            level={level}
            side={side}
            index={index}
            depthPercent={depthPercent(level.total, maxTotal)}
            nSigFigs={nSigFigs}
            showTotal
            onActivate={onRowActivate}
          />
        ))}
      </div>
    </section>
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
  const mid = orderbookMid(orderbook);
  const spread = bookSpread(orderbook);

  return (
    <>
      <div
        data-orderbook-mid
        className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-0 border-b border-border/40 px-2 py-0.5"
      >
        <span className="type-label uppercase text-muted-foreground">Mid</span>
        <span className="type-data font-semibold tabular-nums text-primary">
          {formatPriceWithNSigFigs(mid, nSigFigs)}
        </span>
        <span className="type-label uppercase text-muted-foreground">Spread</span>
        <span className="type-data tabular-nums text-foreground">
          {formatPriceWithNSigFigs(spread.value, nSigFigs)}
        </span>
        <span className="type-data tabular-nums text-muted-foreground">
          {formatSignedPercent(spread.percent)}
        </span>
      </div>

      <div className="@container flex min-h-0 flex-1 flex-col">
        <div
          data-detail-columns
          className="grid min-h-0 flex-1 grid-cols-1 grid-rows-2 @min-[30rem]:grid-cols-2 @min-[30rem]:grid-rows-1"
        >
          <DetailSide
            side="ask"
            levels={asks}
            maxTotal={maxTotal}
            nSigFigs={nSigFigs}
            onRowActivate={onRowActivate}
          />
          <DetailSide
            side="bid"
            levels={bids}
            maxTotal={maxTotal}
            nSigFigs={nSigFigs}
            onRowActivate={onRowActivate}
          />
        </div>
      </div>
    </>
  );
}

export function MobileOrderbookDetail({ symbol, onBack }: MobileOrderbookDetailProps) {
  const widget = useOrderbookWidget(symbol);
  const [selectedRow, setSelectedRow] = useState<OrderbookRowSelection | null>(null);

  const handleRowActivate = useCallback((row: OrderbookRowSelection) => {
    setSelectedRow(row);
  }, []);

  const handleRowSheetOpenChange = useCallback((open: boolean) => {
    if (!open) setSelectedRow(null);
  }, []);

  const { orderbookView, setOrderbookView, displayNSigFigs } = widget;

  const renderContent = () => {
    if (orderbookView === "trades") {
      return (
        <div className="flex min-h-0 flex-1 flex-col px-2 pb-2">
          <OrderbookTrades symbol={symbol} displayNSigFigs={displayNSigFigs} />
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
    <DetailPanel symbol={symbol} onBack={onBack}>
      <DetailTabs value={orderbookView} onChange={setOrderbookView} />
      {renderContent()}
      <MobileOrderbookRowSheet
        open={selectedRow !== null}
        onOpenChange={handleRowSheetOpenChange}
        symbol={symbol}
        row={selectedRow}
        nSigFigs={displayNSigFigs}
      />
    </DetailPanel>
  );
}
