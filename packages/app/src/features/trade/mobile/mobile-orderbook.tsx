import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { BookOpen, ChevronDown, Info } from "lucide-react";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { overlayHost, overlayZ } from "@/components/ui/overlay-layer";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPriceWithNSigFigs } from "@/core/utils/formatters";
import type { DisplayOrderbookLevel } from "@/core/utils/hyperliquid";
import { useStoredMidPrice } from "@/stores/use-market-data-store";

import type { OrderbookRowSelection } from "../components/orderbook-depth";
import { buildRowAriaLabel } from "../components/orderbook-row-label";
import type { TickSizeOption } from "../hooks/use-hyperliquid-orderbook";
import { useOrderbookWidget } from "../hooks/use-orderbook-widget";
import { depthPercent, visibleBookWindow, type BookSide } from "../lib/orderbook-depth-model";
import { withDepthTransition } from "../utils/orderbook-depth-view";
import { formatLevel } from "../utils/orderbook-utils";
import { getDepthStyle } from "../utils/orderbook-widget-shared";

interface MobileOrderbookProps {
  readonly symbol: string;
  readonly layout?: "full" | "compact";
  readonly lastPriceTone?: MobileLastPriceTone | undefined;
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

// The card sizes to the book, so the window is a fixed ten levels a side instead of a measured one:
// ten asks above the last price, ten bids below.
const COMPACT_BOOK_LEVELS = 10;

// One value for every row, the column header and the skeleton: 18px at the 16px root, a notch above
// the 16.2px line box the data type sets so stacked levels read as separate lines.
const BOOK_ROW_HEIGHT_CLASS = "h-[1.125rem]";
const BOOK_ROW_TYPE_CLASS = "type-data tabular-nums";

const BOOK_ROW_BASE_CLASS = `relative isolate z-10 flex w-full shrink-0 items-center gap-1 border-0 bg-transparent px-2 text-left select-none ${BOOK_ROW_HEIGHT_CLASS} ${BOOK_ROW_TYPE_CLASS}`;

const BOOK_ROW_CLASS = `${BOOK_ROW_BASE_CLASS} focus-inset press`;

// The blocks grow only when the form card makes the row taller than the book; at content height
// they are exactly their rows. No shrink floor: nothing may take a level out of the clip.
const BOOK_ASKS_CLASS = "flex grow flex-col-reverse overflow-hidden";
const BOOK_BIDS_CLASS = "flex grow flex-col overflow-hidden";

// Every row carries the detail slot, filled only on tappable rows, so rows and header share a grid.
const BOOK_ROW_DETAIL_SLOT_CLASS = "size-icon-sm shrink-0";

// The footer is its own bar, not a third column row: a hairline closes the book and both controls
// sit in the same chip state layer as the rest of the rail.
const BOOK_FOOTER_CLASS =
  "relative z-10 flex h-8 shrink-0 items-center justify-between gap-1 border-t border-border/40 px-2";

// Auto height, never a fit: ten levels a side, the last-price line and the footer add up to the
// card's height. One 0.5 spacing step separates the header, the blocks, the last line and the
// footer, so no row touches the header band or the footer's hairline.
const BOOK_PANEL_CLASS =
  "relative flex w-full min-w-0 grow flex-col gap-0.5 overflow-hidden bg-transparent";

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

  const cells = (
    <>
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
    </>
  );

  const tappable = price > 0 && onActivate !== undefined;
  const detailSlot = tappable ? (
    <Info aria-hidden="true" className={`${BOOK_ROW_DETAIL_SLOT_CLASS} text-muted-foreground`} />
  ) : (
    <span aria-hidden="true" className={BOOK_ROW_DETAIL_SLOT_CLASS} />
  );

  if (!tappable) {
    return (
      <div
        data-orderbook-row
        data-price={price}
        data-size={size}
        data-total={total}
        data-side={side}
        data-index={index}
        aria-label={buildRowAriaLabel(price, side, formatted)}
        className={BOOK_ROW_BASE_CLASS}
      >
        {cells}
        {detailSlot}
      </div>
    );
  }

  return (
    <button
      type="button"
      data-orderbook-row
      data-price={price}
      data-size={size}
      data-total={total}
      data-side={side}
      data-index={index}
      onClick={(event) => {
        event.stopPropagation();
        onActivate({ side, price, size, total, depthPercent: depth });
      }}
      aria-haspopup="dialog"
      aria-label={buildRowAriaLabel(price, side, formatted)}
      className={BOOK_ROW_CLASS}
    >
      {cells}
      {detailSlot}
    </button>
  );
}

export function MobileBookColumnHeader({ showTotal = false }: { readonly showTotal?: boolean }) {
  return (
    <span
      data-orderbook-header
      className={`flex shrink-0 items-center gap-1 px-2 type-label uppercase text-muted-foreground ${BOOK_ROW_HEIGHT_CLASS}`}
    >
      <span className="min-w-0 flex-1 truncate">Price</span>
      <span className="min-w-0 flex-1 truncate text-right">Size</span>
      {showTotal && <span className="min-w-0 flex-1 truncate text-right">Total</span>}
      <span aria-hidden="true" className={BOOK_ROW_DETAIL_SLOT_CLASS} />
    </span>
  );
}

export type MobileLastPriceTone = "up" | "down" | "neutral";

// The last price sits between two level blocks, so it takes the spacing scale's 2px step: enough
// air around the digits to read as its own line without opening a band between the halves.
const LAST_PRICE_GAP_CLASS = "py-0.5";

const LAST_PRICE_TONE_CLASS: Readonly<Record<MobileLastPriceTone, string>> = {
  up: "text-data-up",
  down: "text-data-down",
  neutral: "text-primary",
};

/** Reads the store the page's existing streams already keep current, so the book opens none. */
export function MobileBookPriceBlock({
  symbol,
  nSigFigs,
  tone = "neutral",
}: {
  readonly symbol: string;
  readonly nSigFigs: number;
  readonly tone?: MobileLastPriceTone | undefined;
}) {
  const lastPrice = useStoredMidPrice(symbol);
  const lastText = formatPriceWithNSigFigs(lastPrice ?? Number.NaN, nSigFigs);

  return (
    <div
      data-orderbook-price
      className={`relative z-10 flex shrink-0 items-center justify-center px-2 text-center ${LAST_PRICE_GAP_CLASS}`}
    >
      <span className="flex w-full min-w-0 items-baseline justify-center">
        <span className="sr-only">Last price</span>
        <span
          data-orderbook-last
          className={`min-w-0 truncate text-[length:var(--text-title)] leading-none font-semibold tabular-nums ${LAST_PRICE_TONE_CLASS[tone]}`}
        >
          {lastText}
        </span>
      </span>
    </div>
  );
}

const PRECISION_TRIGGER_CLASS =
  "hit-area focus-ring motion-control press inline-flex h-6 items-center gap-0.5 rounded-chip px-1.5 text-[length:var(--text-label)] leading-(--line-height-label) font-medium text-muted-foreground hover:bg-(--control-hover-bg) hover:text-foreground active:bg-(--control-active-bg) active:text-foreground";

const BOOK_VIEW_BUTTON_CLASS =
  "hit-area focus-ring motion-control press inline-flex size-6 shrink-0 items-center justify-center rounded-chip text-muted-foreground hover:bg-(--control-hover-bg) hover:text-foreground active:bg-(--control-active-bg) active:text-foreground";

const PRECISION_MENU_SURFACE = surfaceAttrs({ role: "overlay" });

const PRECISION_MENU_GAP = 4;
// Under this much room above the trigger the menu would run past the viewport, so it opens down.
const PRECISION_MENU_MIN_ABOVE = 200;
const PRECISION_MENU_MIN_WIDTH = 80;

const PRECISION_ROW_CLASS =
  "hit-area focus-inset motion-control press flex h-8 w-full items-center rounded-sm px-2 text-left text-[length:var(--text-label)] font-medium tabular-nums text-foreground aria-selected:bg-(--selected-fill) aria-selected:font-semibold aria-selected:text-(--selected-ink)";

interface PrecisionMenuAnchor {
  readonly left: number;
  readonly minWidth: number;
  readonly top?: number;
  readonly bottom?: number;
}

/**
 * The footer sits inside a clipped panel, so the list cannot live in the book; it is portalled to
 * the overlay host and fixed to the trigger, the way the order-type chip's list behaves.
 */
function BookPrecisionControl({
  value,
  options,
  onChange,
}: {
  readonly value: number;
  readonly options: readonly TickSizeOption[];
  readonly onChange: (value: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<PrecisionMenuAnchor | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const listId = useId();
  const selectedIndex = options.findIndex((option) => option.value === value);
  const selectedLabel = options[selectedIndex]?.label ?? String(value);

  const placeMenu = useCallback((): void => {
    const trigger = triggerRef.current;
    if (trigger === null) return;
    const box = trigger.getBoundingClientRect();
    setAnchor({
      left: box.left,
      minWidth: Math.max(box.width, PRECISION_MENU_MIN_WIDTH),
      ...(box.top >= PRECISION_MENU_MIN_ABOVE
        ? { bottom: window.innerHeight - box.top + PRECISION_MENU_GAP }
        : { top: box.bottom + PRECISION_MENU_GAP }),
    });
  }, []);

  const closeMenu = useCallback((): void => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return () => {};
    const closeOnOutsidePress = (event: Event): void => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (triggerRef.current?.contains(target) === true) return;
      // A press that lands on the menu itself must reach the option, not dismiss it first.
      if (listRef.current?.contains(target) === true) return;
      setOpen(false);
    };
    const reposition = (): void => {
      placeMenu();
    };
    document.addEventListener("pointerdown", closeOnOutsidePress);
    window.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", reposition);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePress);
      window.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
    };
  }, [open, placeMenu]);

  useLayoutEffect(() => {
    if (!open || anchor === null) return;
    optionRefs.current[Math.max(selectedIndex, 0)]?.focus();
  }, [anchor, open, selectedIndex]);

  const moveFocus = (delta: number): void => {
    const count = options.length;
    const activeIndex = optionRefs.current.findIndex((node) => node === document.activeElement);
    const from = activeIndex === -1 ? Math.max(selectedIndex, 0) : activeIndex;
    optionRefs.current[(from + delta + count) % count]?.focus();
  };

  const handleListKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (options.length === 0) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeMenu();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      moveFocus(event.key === "ArrowDown" ? 1 : -1);
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      optionRefs.current[event.key === "Home" ? 0 : options.length - 1]?.focus();
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-orderbook-precision
        aria-label="Price precision"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => {
          if (open) {
            closeMenu();
            return;
          }
          placeMenu();
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
        className={PRECISION_TRIGGER_CLASS}
      >
        <span className="min-w-0 truncate">{selectedLabel}</span>
        <ChevronDown aria-hidden="true" className="size-icon-sm shrink-0 text-muted-foreground" />
      </button>
      {open && anchor !== null
        ? createPortal(
            <div
              ref={listRef}
              id={listId}
              {...PRECISION_MENU_SURFACE}
              // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- trigger-anchored popover listbox; a native select cannot host this surface
              role="listbox"
              tabIndex={-1}
              aria-label="Price precision"
              onKeyDown={handleListKeyDown}
              style={{
                left: anchor.left,
                top: anchor.top,
                bottom: anchor.bottom,
                minWidth: anchor.minWidth,
                zIndex: overlayZ("popover"),
              }}
              className="fixed flex max-h-48 flex-col gap-0.5 overflow-y-auto rounded-control p-2"
            >
              {options.map((option, index) => (
                <button
                  key={option.value}
                  ref={(node) => {
                    optionRefs.current[index] = node;
                  }}
                  type="button"
                  // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- options are buttons here; <option> only exists inside <select>
                  role="option"
                  aria-selected={option.value === value}
                  onClick={() => {
                    onChange(option.value);
                    closeMenu();
                  }}
                  className={PRECISION_ROW_CLASS}
                >
                  {option.label}
                </button>
              ))}
            </div>,
            overlayHost(),
          )
        : null}
    </>
  );
}

function BookFooter({
  nSigFigs,
  precisionOptions,
  onPrecisionChange,
  onOpenBookView,
}: {
  readonly nSigFigs: number;
  readonly precisionOptions: readonly TickSizeOption[];
  readonly onPrecisionChange: (value: number) => void;
  readonly onOpenBookView: (() => void) | undefined;
}) {
  return (
    <div data-orderbook-footer className={BOOK_FOOTER_CLASS}>
      {precisionOptions.length === 0 ? null : (
        <BookPrecisionControl
          value={nSigFigs}
          options={precisionOptions}
          onChange={onPrecisionChange}
        />
      )}
      {onOpenBookView === undefined ? null : (
        <button
          type="button"
          data-orderbook-open-view=""
          aria-label="Open full order book"
          onClick={onOpenBookView}
          className={BOOK_VIEW_BUTTON_CLASS}
        >
          <BookOpen aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  );
}

// Content-sized on purpose: the panel is in ordinary flow inside the card body, so the levels set
// its height and no parent height can squeeze them out of the clip.
function OrderbookPanel({
  layout,
  children,
}: {
  readonly layout: string;
  readonly children: ReactNode;
}) {
  return (
    <section
      data-orderbook-panel
      data-layout={layout}
      data-variant="flat"
      className={BOOK_PANEL_CLASS}
    >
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
        className="flex flex-col gap-0.5"
      >
        {Array.from({ length: COMPACT_BOOK_LEVELS }, (_, index) => (
          <div
            key={`ask-${index}`}
            className={`flex items-center gap-1 px-2 ${BOOK_ROW_HEIGHT_CLASS}`}
          >
            <Skeleton className="h-2 flex-1" />
            <Skeleton className="h-2 flex-1" />
          </div>
        ))}
        <div className={`flex items-center justify-center px-2 ${BOOK_ROW_HEIGHT_CLASS}`}>
          <Skeleton className="h-2 w-20" />
        </div>
        {Array.from({ length: COMPACT_BOOK_LEVELS }, (_, index) => (
          <div
            key={`bid-${index}`}
            className={`flex items-center gap-1 px-2 ${BOOK_ROW_HEIGHT_CLASS}`}
          >
            <Skeleton className="h-2 flex-1" />
            <Skeleton className="h-2 flex-1" />
          </div>
        ))}
      </output>
    </OrderbookPanel>
  );
}

export function MobileOrderbook({
  symbol,
  layout = "full",
  lastPriceTone,
  onOpenDetail,
}: MobileOrderbookProps) {
  const widget = useOrderbookWidget(symbol);

  if (widget.status === "error") {
    return (
      <OrderbookPanel layout={layout}>
        <div role="alert" className="p-2">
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

  const { orderbook, displayNSigFigs, effectiveNSigFigs, scalingOptions, handleNSigFigsChange } =
    widget;
  const { asks, bids, maxTotal } = visibleBookWindow(orderbook, COMPACT_BOOK_LEVELS, "base");

  return (
    <OrderbookPanel layout={layout}>
      <MobileBookColumnHeader />

      <div data-book-side="ask" className={BOOK_ASKS_CLASS}>
        {asks.map((level, index) => (
          <MobileBookRow
            key={`ask-${level.price}`}
            level={level}
            side="ask"
            index={index}
            depthPercent={depthPercent(level.total, maxTotal)}
            nSigFigs={displayNSigFigs}
          />
        ))}
      </div>

      <MobileBookPriceBlock symbol={symbol} nSigFigs={displayNSigFigs} tone={lastPriceTone} />

      <div data-book-side="bid" className={BOOK_BIDS_CLASS}>
        {bids.map((level, index) => (
          <MobileBookRow
            key={`bid-${level.price}`}
            level={level}
            side="bid"
            index={index}
            depthPercent={depthPercent(level.total, maxTotal)}
            nSigFigs={displayNSigFigs}
          />
        ))}
      </div>

      <BookFooter
        nSigFigs={effectiveNSigFigs ?? 0}
        precisionOptions={scalingOptions}
        onPrecisionChange={handleNSigFigsChange}
        onOpenBookView={onOpenDetail}
      />
    </OrderbookPanel>
  );
}
