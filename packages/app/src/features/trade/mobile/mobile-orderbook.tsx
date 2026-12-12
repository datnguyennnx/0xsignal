import { useCallback, useMemo, type ReactNode } from "react";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPriceWithNSigFigs, formatSignedPercent } from "@/core/utils/formatters";
import type { DisplayOrderbookLevel } from "@/core/utils/hyperliquid";

import type { OrderbookRowSelection } from "../components/orderbook-depth";
import { buildRowAriaLabel } from "../components/orderbook-row-label";
import { useOrderbookWidget } from "../hooks/use-orderbook-widget";
import {
  bookSpread,
  depthPercent,
  orderbookMid,
  visibleBookWindow,
  type BookSide,
} from "../lib/orderbook-depth-model";
import { withDepthTransition } from "../utils/orderbook-depth-view";
import { formatLevel } from "../utils/orderbook-utils";
import { getDepthStyle } from "../utils/orderbook-widget-shared";

interface MobileOrderbookProps {
  readonly symbol: string;
  readonly layout?: "full" | "compact";
  readonly onOpenDetail?: (() => void) | undefined;
}

export interface MobileBookRowProps {
  readonly level: DisplayOrderbookLevel;
  readonly side: BookSide;
  readonly index: number;
  readonly depthPercent: number;
  readonly nSigFigs: number;
  readonly showTotal?: boolean;
  readonly onActivate?: ((row: OrderbookRowSelection) => void) | undefined;
}

const ROOT_LEVELS = 6;

export const BOOK_ROW_HEIGHT_CLASS = "h-5";
const BOOK_ROW_HEIGHT = "1.25rem";
const BOOK_ROW_TYPE_CLASS =
  "font-sans text-[length:calc(var(--text-data)_-_0.07rem)] leading-(--line-height-data) tabular-nums";

const BOOK_ROW_CLASS = `relative isolate z-10 flex w-full shrink-0 items-center gap-1 border-0 bg-transparent px-2 text-left select-none focus-inset hit-area ${BOOK_ROW_HEIGHT_CLASS} ${BOOK_ROW_TYPE_CLASS}`;

function priceInkClass(price: number, side: BookSide): string {
  if (price <= 0) return "text-muted-foreground";
  return side === "bid" ? "text-(--book-up-ink)" : "text-(--book-down-ink)";
}

export function MobileBookRow({
  level,
  side,
  index,
  depthPercent: depth,
  nSigFigs,
  showTotal = false,
  onActivate,
}: MobileBookRowProps) {
  const { price, size, total } = level;
  const formatted = formatLevel(price, size, total, nSigFigs);
  const depthStyle = useMemo(() => withDepthTransition(getDepthStyle(depth, side)), [depth, side]);
  const selection: OrderbookRowSelection = { side, price, size, total, depthPercent: depth };

  return (
    <button
      type="button"
      disabled={price <= 0}
      data-orderbook-row
      data-price={price}
      data-size={size}
      data-total={total}
      data-side={side}
      data-index={index}
      style={{ height: BOOK_ROW_HEIGHT }}
      onClick={
        price > 0 && onActivate !== undefined
          ? (event) => {
              event.stopPropagation();
              onActivate(selection);
            }
          : undefined
      }
      aria-haspopup={onActivate === undefined ? undefined : "dialog"}
      aria-label={buildRowAriaLabel(price, side, formatted)}
      className={BOOK_ROW_CLASS}
    >
      {price > 0 && (
        <span
          aria-hidden="true"
          className={`absolute inset-y-0 right-0 -z-10 block opacity-(--depth-fill-opacity) ${
            side === "bid" ? "bg-gain" : "bg-loss"
          }`}
          style={depthStyle}
        />
      )}
      <span className={`min-w-0 flex-1 truncate font-medium ${priceInkClass(price, side)}`}>
        {formatted.formattedPrice}
      </span>
      <span className="min-w-0 flex-1 truncate text-right text-foreground">
        {formatted.formattedSize}
      </span>
      {showTotal && (
        <span className="min-w-0 flex-1 truncate text-right text-primary">
          {formatted.formattedTotal}
        </span>
      )}
    </button>
  );
}

export function MobileBookColumnHeader({ showTotal = false }: { readonly showTotal?: boolean }) {
  return (
    <span
      data-orderbook-header
      className={`flex shrink-0 items-center gap-1 border-b border-border/40 px-2 type-label uppercase text-muted-foreground ${BOOK_ROW_HEIGHT_CLASS}`}
    >
      <span className="min-w-0 flex-1 truncate">Price</span>
      <span className="min-w-0 flex-1 truncate text-right">Size</span>
      {showTotal && <span className="min-w-0 flex-1 truncate text-right">Total</span>}
    </span>
  );
}

function OrderbookPanel({
  layout,
  onClick,
  openLabel,
  children,
}: {
  readonly layout: string;
  readonly onClick?: (() => void) | undefined;
  readonly openLabel?: string | undefined;
  readonly children: ReactNode;
}) {
  return (
    <section
      data-orderbook-panel
      data-layout={layout}
      data-variant="flat"
      className="relative flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-transparent"
    >
      {onClick === undefined ? null : (
        <button
          type="button"
          data-orderbook-open=""
          aria-label={openLabel}
          onClick={onClick}
          className="absolute inset-0 z-0 cursor-pointer"
        />
      )}
      {children}
    </section>
  );
}

function LoadingState({ layout }: { readonly layout: string }) {
  return (
    <OrderbookPanel layout={layout}>
      <output
        aria-live="polite"
        aria-busy="true"
        aria-label="Loading order book"
        className="flex min-h-0 flex-1 flex-col overflow-hidden p-1"
      >
        {Array.from({ length: ROOT_LEVELS }, (_, index) => (
          <div
            key={`ask-${index}`}
            className={`flex items-center gap-1 px-1 ${BOOK_ROW_HEIGHT_CLASS}`}
          >
            <Skeleton className="h-2 flex-1" />
            <Skeleton className="h-2 flex-1" />
          </div>
        ))}
        <div className={`flex items-center justify-center px-1 ${BOOK_ROW_HEIGHT_CLASS}`}>
          <Skeleton className="h-2 w-20" />
        </div>
        {Array.from({ length: ROOT_LEVELS }, (_, index) => (
          <div
            key={`bid-${index}`}
            className={`flex items-center gap-1 px-1 ${BOOK_ROW_HEIGHT_CLASS}`}
          >
            <Skeleton className="h-2 flex-1" />
            <Skeleton className="h-2 flex-1" />
          </div>
        ))}
      </output>
    </OrderbookPanel>
  );
}

export function MobileOrderbook({ symbol, layout = "full", onOpenDetail }: MobileOrderbookProps) {
  const widget = useOrderbookWidget(symbol);
  const handleRowActivate = useCallback(
    (_row: OrderbookRowSelection) => {
      onOpenDetail?.();
    },
    [onOpenDetail],
  );
  const rowActivate = onOpenDetail === undefined ? undefined : handleRowActivate;

  if (widget.status === "error") {
    return (
      <OrderbookPanel layout={layout}>
        <div role="alert" className="flex min-h-0 flex-1 items-center justify-center p-2">
          <ErrorState
            title="Couldn't load order book"
            description={widget.description}
            retryAction={widget.retry}
            className="py-6"
          />
        </div>
      </OrderbookPanel>
    );
  }

  if (widget.status === "loading") {
    return <LoadingState layout={layout} />;
  }

  if (widget.status === "empty") {
    return (
      <OrderbookPanel layout={layout}>
        <EmptyState title="No order book data" description="Waiting for the book to populate." />
      </OrderbookPanel>
    );
  }

  const { orderbook, displayNSigFigs } = widget;
  const { asks, bids, maxTotal } = visibleBookWindow(orderbook, ROOT_LEVELS, "base");
  const mid = orderbookMid(orderbook);
  const spread = bookSpread(orderbook);
  const detailLabel =
    onOpenDetail === undefined ? undefined : `Open ${symbol.toUpperCase()} order book detail`;

  return (
    <OrderbookPanel layout={layout} onClick={onOpenDetail} openLabel={detailLabel}>
      <button
        type="button"
        aria-label={detailLabel}
        onClick={onOpenDetail}
        className="relative z-10 hit-area w-full shrink-0 text-left focus-inset"
      >
        <MobileBookColumnHeader />
      </button>

      <div data-book-side="ask" className="flex flex-none flex-col-reverse">
        {asks.map((level, index) => (
          <MobileBookRow
            key={`ask-${level.price}`}
            level={level}
            side="ask"
            index={index}
            depthPercent={depthPercent(level.total, maxTotal)}
            nSigFigs={displayNSigFigs}
            onActivate={rowActivate}
          />
        ))}
      </div>

      <button
        type="button"
        data-orderbook-mid
        onClick={onOpenDetail}
        className="relative z-10 hit-area flex h-5 w-full shrink-0 items-center gap-1 border-y border-border/40 px-2 text-left focus-inset"
      >
        <span className="type-label uppercase text-muted-foreground">Mid</span>
        <span className="min-w-0 truncate type-data font-semibold tabular-nums text-primary">
          {formatPriceWithNSigFigs(mid, displayNSigFigs)}
        </span>
        <span className="ml-auto shrink-0 type-label tabular-nums text-muted-foreground">
          {formatSignedPercent(spread.percent)}
        </span>
      </button>

      <div data-book-side="bid" className="flex flex-none flex-col">
        {bids.map((level, index) => (
          <MobileBookRow
            key={`bid-${level.price}`}
            level={level}
            side="bid"
            index={index}
            depthPercent={depthPercent(level.total, maxTotal)}
            nSigFigs={displayNSigFigs}
            onActivate={rowActivate}
          />
        ))}
      </div>
    </OrderbookPanel>
  );
}
