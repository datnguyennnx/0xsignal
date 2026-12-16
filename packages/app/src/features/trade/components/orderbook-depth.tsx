import {
  memo,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { getDepthStyle, resolveBookDisplayNSigFigs } from "../utils/orderbook-widget-shared";
import { Surface } from "@/components/surface/surface";
import { overlayHost, overlayZ } from "@/components/ui/overlay-layer";
import { remToPx } from "@/core/utils/rem";
import { observeResize } from "@/lib/resize-observer";
import { formatPriceWithNSigFigs, formatSize, formatSignedPercent } from "@/core/utils/formatters";
import { type PopupData, formatLevel, ROW_HEIGHT_CLASS } from "../utils/orderbook-utils";
import {
  HANDOFF_FADE_CLASS,
  emptySideNotice,
  withDepthTransition,
} from "../utils/orderbook-depth-view";
import {
  type BookSide,
  type OrderbookBook,
  type PopupPlacement,
  bookSpread,
  depthPercent as depthPercentOfTotal,
  popupLevelSummary,
  popupPlacement,
  visibleBookWindow,
} from "../lib/orderbook-depth-model";
import { useOrderbookRows } from "../hooks/use-orderbook-rows";
import { OrderRowCells } from "./orderbook-row-cells";
import { buildRowAriaLabel } from "./orderbook-row-label";

interface RowIndex {
  side: BookSide;
  index: number;
}

export interface OrderbookHoverRect {
  rowRect: DOMRect;
  panelRect: DOMRect | null;
}

export interface OrderbookPopupAnchor {
  rowRect: DOMRect;
  viewportWidth: number;
  bounds: { top: number; right: number; bottom: number; left: number };
}

export interface OrderbookRowSelection {
  side: BookSide;
  price: number;
  size: number;
  total: number;
  depthPercent: number;
}

const POPUP_WIDTH_REM = 16;
const POPUP_GAP_REM = 0.5;

interface OrderRowProps {
  price: number;
  size: number;
  total: number;
  depthPercent: number;
  side: BookSide;
  index: number;
  isHovered: boolean;
  isInRange: boolean;
  detailsId: string;
  onHover: (data: PopupData | null, index?: number, point?: OrderbookHoverRect) => void;
  onRowActivate?: ((row: OrderbookRowSelection) => void) | undefined;
  nSigFigs: number;
  rowHeightPx: number;
}

const OrderRow = memo(
  ({
    price,
    size,
    total,
    depthPercent,
    side,
    index,
    isHovered,
    isInRange,
    detailsId,
    onHover,
    onRowActivate,
    nSigFigs,
    rowHeightPx,
  }: OrderRowProps) => {
    // formatLevel uses module-level cache — stable output for same price+nSigFigs
    const formatted = formatLevel(price, size, total, nSigFigs);

    const depthStyle = useMemo(
      () => withDepthTransition(getDepthStyle(depthPercent, side)),
      [depthPercent, side],
    );

    // Stable event handlers — created once, never recreated per row
    const handlePointerEnter = useCallback(
      (e: ReactPointerEvent<HTMLButtonElement>) => {
        if (e.pointerType !== "mouse") return;
        const dataset = e.currentTarget.dataset;
        if (dataset.price === undefined) return;
        const rowSide = dataset.side;
        if (rowSide !== "bid" && rowSide !== "ask") return;
        const panelRect =
          e.currentTarget.closest<HTMLElement>("[data-orderbook-panel]")?.getBoundingClientRect() ??
          null;
        onHover(
          {
            price: Number(dataset.price),
            size: Number(dataset.size),
            total: Number(dataset.total),
            side: rowSide,
          },
          Number(dataset.index),
          { rowRect: e.currentTarget.getBoundingClientRect(), panelRect },
        );
      },
      [onHover],
    );

    const handlePointerLeave = useCallback(() => {
      onHover(null);
    }, [onHover]);

    const handleActivate = useCallback(() => {
      onRowActivate?.({ side, price, size, total, depthPercent });
    }, [onRowActivate, side, price, size, total, depthPercent]);

    const rowAriaLabel = buildRowAriaLabel(price, side, formatted);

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
        style={{ height: rowHeightPx }}
        onPointerEnter={price > 0 ? handlePointerEnter : undefined}
        onPointerLeave={price > 0 ? handlePointerLeave : undefined}
        onPointerCancel={price > 0 ? handlePointerLeave : undefined}
        onBlur={price > 0 ? handlePointerLeave : undefined}
        onClick={price > 0 && onRowActivate !== undefined ? handleActivate : undefined}
        aria-haspopup={onRowActivate === undefined ? undefined : "dialog"}
        className={`${ROW_HEIGHT_CLASS} relative isolate flex w-full items-center px-2 gap-1 text-left tabular-nums select-none shrink-0 focus-inset bg-transparent border-0 ${
          isHovered ? "bg-(--state-hover-fill)" : "hover:bg-(--state-hover-fill)"
        }`}
        aria-label={rowAriaLabel}
        aria-describedby={price > 0 && isHovered ? detailsId : undefined}
      >
        <OrderRowCells
          price={price}
          side={side}
          isInRange={isInRange}
          depthStyle={depthStyle}
          formatted={formatted}
        />
      </button>
    );
  },
  (prev, next) =>
    prev.price === next.price &&
    prev.size === next.size &&
    prev.total === next.total &&
    prev.depthPercent === next.depthPercent &&
    prev.side === next.side &&
    prev.index === next.index &&
    prev.isHovered === next.isHovered &&
    prev.isInRange === next.isInRange &&
    prev.detailsId === next.detailsId &&
    prev.nSigFigs === next.nSigFigs &&
    prev.rowHeightPx === next.rowHeightPx &&
    prev.onHover === next.onHover &&
    prev.onRowActivate === next.onRowActivate,
);

OrderRow.displayName = "OrderRow";

/** The spread strip's box, shared with the loading placeholder so both reserve one height. */
function OrderbookSpreadRow({ children }: { children: ReactNode }) {
  return (
    <div className={`${ROW_HEIGHT_CLASS} flex items-center justify-center gap-inline shrink-0`}>
      {children}
    </div>
  );
}

function EmptySideRow({ text, heightPx }: { text: string; heightPx: number }) {
  return (
    <div
      className={`${ROW_HEIGHT_CLASS} flex items-center justify-center px-2 type-data text-muted-foreground shrink-0`}
      style={{ height: heightPx }}
    >
      {text}
    </div>
  );
}

export const OrderbookColumnHeader = memo(function OrderbookColumnHeader({
  pairFocus,
}: {
  pairFocus: string;
}) {
  return (
    <div
      className={`${ROW_HEIGHT_CLASS} flex items-center px-2 type-label uppercase text-muted-foreground shrink-0`}
    >
      <span className="min-w-0 flex-1 truncate">Price</span>
      <span className="hidden min-w-0 flex-1 truncate text-right @min-[10rem]:block">
        {pairFocus === "quote" ? "Value" : "Size"}
      </span>
      <span className="min-w-0 flex-1 truncate text-right">
        {pairFocus === "quote" ? "Total Val" : "Total"}
      </span>
    </div>
  );
});

function OrderbookPlaceholderRows({ count, heightPx }: { count: number; heightPx: number }) {
  return (
    <div className="flex-none overflow-hidden flex flex-col" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className={`${ROW_HEIGHT_CLASS} flex items-center gap-inline shrink-0`}
          style={{ height: heightPx }}
        >
          <Skeleton className="h-2.5 flex-1" />
          <Skeleton className="hidden h-2.5 flex-1 @min-[10rem]:block" />
          <Skeleton className="h-2.5 flex-1" />
        </div>
      ))}
    </div>
  );
}

/** Reserves the loaded book's box: toolbar + column header + both depth halves + spread. */
export function OrderbookPlaceholder({ pairFocus }: { pairFocus: string }) {
  const { bodyRef, rowsPerHalf, rowHeightPx } = useOrderbookRows();
  const visibleRows = rowsPerHalf;

  return (
    <Surface
      as="output"
      surfaceRole="card"
      radius="panel"
      className={`${HANDOFF_FADE_CLASS} relative isolate h-full flex flex-col p-panel gap-inline`}
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading order book"
    >
      <div className="flex items-center justify-between gap-inline shrink-0" aria-hidden="true">
        <Skeleton className="h-7 w-[4.5rem]" />
        <Skeleton className="h-7 w-20" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col @container">
        <div aria-hidden="true">
          <OrderbookColumnHeader pairFocus={pairFocus} />
        </div>
        <div
          ref={bodyRef}
          className="flex flex-col flex-1 min-h-0 overflow-hidden"
          aria-hidden="true"
        >
          <OrderbookPlaceholderRows count={visibleRows} heightPx={rowHeightPx} />
          <OrderbookSpreadRow>
            <span className="type-data font-medium text-muted-foreground">Spread</span>
            <Skeleton className="h-3 w-12" />
            <Skeleton className="h-3 w-10" />
          </OrderbookSpreadRow>
          <OrderbookPlaceholderRows count={visibleRows} heightPx={rowHeightPx} />
        </div>
      </div>
    </Surface>
  );
}

interface OrderbookPopupProps {
  detailsId: string;
  popupData: PopupData | null;
  geometry: PopupPlacement | null;
  containerRef: RefObject<HTMLDivElement | null>;
  symbol: string;
  pairFocus: string;
  displayNSigFigs: number;
}

interface OrderbookPopupContentProps {
  popupData: PopupData;
  symbol: string;
  pairFocus: string;
  displayNSigFigs: number;
}

function OrderbookPopupContent({
  popupData,
  symbol,
  pairFocus,
  displayNSigFigs,
}: OrderbookPopupContentProps) {
  return (
    <Surface
      surfaceRole="control"
      radius="overlay"
      shape="rect"
      className="flex w-full flex-col gap-stack p-3 text-popover-foreground"
    >
      <div className="flex items-center justify-between">
        <span className="type-label text-muted-foreground uppercase">
          {popupData.side === "ask" ? "Ask" : "Bid"}
        </span>
        <span className="type-label text-muted-foreground">{symbol.toUpperCase()}</span>
      </div>
      <div className="space-y-2">
        <div className="flex justify-between">
          <span className="type-label text-muted-foreground">Price</span>
          <span className="type-data tabular-nums font-medium">
            {formatPriceWithNSigFigs(popupData.price, displayNSigFigs)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="type-label text-muted-foreground">
            {pairFocus === "quote" ? "Value" : "Size"}
          </span>
          <span className="type-data tabular-nums">{formatSize(popupData.size)}</span>
        </div>
        <div className="flex justify-between">
          <span className="type-label text-muted-foreground">
            {pairFocus === "quote" ? "Total Val" : "Total"}
          </span>
          <span className="type-data tabular-nums font-medium">{formatSize(popupData.total)}</span>
        </div>
        {popupData.cumulativeSize !== undefined && popupData.cumulativeSize > popupData.size && (
          <>
            <div className="type-data text-muted-foreground uppercase">To Best Price</div>
            <div className="flex justify-between">
              <span className="type-label text-muted-foreground">Avg Price</span>
              <span className="type-data tabular-nums font-medium">
                {popupData.avgPrice !== undefined && popupData.avgPrice !== 0
                  ? formatPriceWithNSigFigs(popupData.avgPrice, displayNSigFigs)
                  : "-"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="type-label text-muted-foreground">Total Size</span>
              <span className="type-data tabular-nums">{formatSize(popupData.cumulativeSize)}</span>
            </div>
          </>
        )}
      </div>
    </Surface>
  );
}

function OrderbookPopup({
  detailsId,
  popupData,
  geometry,
  containerRef,
  symbol,
  pairFocus,
  displayNSigFigs,
}: OrderbookPopupProps) {
  return (
    <div
      id={detailsId}
      role="tooltip"
      ref={containerRef}
      aria-hidden={popupData === null ? true : undefined}
      className="fixed -translate-y-1/2"
      style={{
        top: geometry?.top ?? 0,
        left: geometry?.left ?? 0,
        width: geometry?.widthPx ?? remToPx(POPUP_WIDTH_REM),
        zIndex: overlayZ("tooltip"),
        // Keep the unmeasured popup invisible without hiding it from assistive tech once it has data.
        visibility: popupData === null ? "hidden" : undefined,
        opacity: popupData !== null && geometry?.measured === true ? undefined : 0,
        pointerEvents: "none",
      }}
    >
      {popupData !== null && (
        <OrderbookPopupContent
          popupData={popupData}
          symbol={symbol}
          pairFocus={pairFocus}
          displayNSigFigs={displayNSigFigs}
        />
      )}
    </div>
  );
}

interface OrderbookDepthProps {
  symbol: string;
  orderbook: OrderbookBook;
  pairFocus: string;
  effectiveNSigFigs: number | null;
  hoveredIndex: RowIndex | null;
  hoverTarget: PopupData | null;
  popupAnchor: OrderbookPopupAnchor | null;
  onHover: (data: PopupData | null, index?: number, point?: OrderbookHoverRect) => void;
  midPrice?: number | undefined;
  onRowActivate?: ((row: OrderbookRowSelection) => void) | undefined;
}

export function OrderbookDepth({
  symbol,
  orderbook,
  pairFocus,
  effectiveNSigFigs,
  hoveredIndex,
  hoverTarget,
  popupAnchor,
  onHover,
  midPrice,
  onRowActivate,
}: OrderbookDepthProps) {
  const { bodyRef, rowsPerHalf, rowHeightPx } = useOrderbookRows();
  const visibleRows = rowsPerHalf;
  const displayNSigFigs = resolveBookDisplayNSigFigs(effectiveNSigFigs);
  const detailsId = useId();
  // Capping each half at the measured rows keeps a stale measurement from clipping a row mid-height.
  const halfMaxHeightPx = visibleRows * rowHeightPx;

  const {
    asks: visibleAsks,
    bids: visibleBids,
    maxTotal,
  } = useMemo(
    () => visibleBookWindow(orderbook, visibleRows, pairFocus),
    [orderbook, pairFocus, visibleRows],
  );

  const { value: spread, percent: spreadPercent } = useMemo(
    () => bookSpread(orderbook),
    [orderbook],
  );

  const popupData = useMemo(
    () => popupLevelSummary(orderbook, hoverTarget, pairFocus),
    [hoverTarget, orderbook, pairFocus],
  );

  const popupRef = useRef<HTMLDivElement | null>(null);
  const [popupHeightPx, setPopupHeightPx] = useState(0);

  useLayoutEffect(() => {
    const element = popupRef.current;
    if (element === null) return () => {};
    const apply = (heightPx: number) => {
      setPopupHeightPx((previous) => (previous === heightPx ? previous : heightPx));
    };
    apply(element.getBoundingClientRect().height);
    return observeResize(element, (entry) => {
      if (entry.contentRect.height === 0) return;
      apply(entry.contentRect.height);
    });
  }, []);

  const popupGeometry = useMemo(
    () =>
      popupPlacement(
        popupAnchor === null
          ? null
          : {
              rowTop: popupAnchor.rowRect.top,
              rowHeight: popupAnchor.rowRect.height,
              bounds: popupAnchor.bounds,
              viewportWidth: popupAnchor.viewportWidth,
            },
        {
          heightPx: popupHeightPx,
          gapPx: remToPx(POPUP_GAP_REM),
          widthPx: remToPx(POPUP_WIDTH_REM),
        },
      ),
    [popupAnchor, popupHeightPx],
  );

  const isRowHovered = (side: BookSide, index: number) =>
    hoveredIndex?.side === side && hoveredIndex?.index === index;

  const isRowInHighlightRange = (side: BookSide, index: number) => {
    if (!hoveredIndex || hoveredIndex.side !== side) return false;
    return index <= hoveredIndex.index;
  };

  const askNotice = emptySideNotice("ask", visibleAsks.length);
  const bidNotice = emptySideNotice("bid", visibleBids.length);

  return (
    <>
      <div
        ref={bodyRef}
        className={`${HANDOFF_FADE_CLASS} flex flex-col flex-1 min-h-0 overflow-hidden`}
      >
        <div
          className="flex-none overflow-hidden flex flex-col-reverse"
          style={{ maxHeight: halfMaxHeightPx > 0 ? halfMaxHeightPx : undefined }}
        >
          {askNotice !== null && <EmptySideRow text={askNotice} heightPx={rowHeightPx} />}
          {visibleAsks.map((level, index) => (
            <OrderRow
              key={`ask-${level.price}`}
              price={level.price}
              size={level.size}
              total={level.total}
              depthPercent={depthPercentOfTotal(level.total, maxTotal)}
              side="ask"
              index={index}
              isHovered={isRowHovered("ask", index)}
              isInRange={isRowInHighlightRange("ask", index)}
              detailsId={detailsId}
              onHover={onHover}
              onRowActivate={onRowActivate}
              nSigFigs={displayNSigFigs}
              rowHeightPx={rowHeightPx}
            />
          ))}
        </div>

        <OrderbookSpreadRow>
          {midPrice !== undefined && midPrice > 0 && (
            <>
              <span className="type-label uppercase text-muted-foreground">Mid</span>
              <span className="type-data tabular-nums text-muted-foreground">
                {formatPriceWithNSigFigs(midPrice, displayNSigFigs)}
              </span>
            </>
          )}
          <span className="type-data font-medium text-muted-foreground">Spread</span>
          <span className="type-data tabular-nums text-muted-foreground">
            {formatPriceWithNSigFigs(spread, displayNSigFigs)}
          </span>
          <span className="type-data tabular-nums text-muted-foreground">
            {formatSignedPercent(spreadPercent)}
          </span>
        </OrderbookSpreadRow>

        <div
          className="flex-none overflow-hidden flex flex-col relative"
          style={{ maxHeight: halfMaxHeightPx > 0 ? halfMaxHeightPx : undefined }}
        >
          {bidNotice !== null && <EmptySideRow text={bidNotice} heightPx={rowHeightPx} />}
          {visibleBids.map((level, index) => (
            <OrderRow
              key={`bid-${level.price}`}
              price={level.price}
              size={level.size}
              total={level.total}
              depthPercent={depthPercentOfTotal(level.total, maxTotal)}
              side="bid"
              index={index}
              isHovered={isRowHovered("bid", index)}
              isInRange={isRowInHighlightRange("bid", index)}
              detailsId={detailsId}
              onHover={onHover}
              onRowActivate={onRowActivate}
              nSigFigs={displayNSigFigs}
              rowHeightPx={rowHeightPx}
            />
          ))}
        </div>
      </div>

      {createPortal(
        <OrderbookPopup
          detailsId={detailsId}
          popupData={popupData}
          geometry={popupGeometry}
          containerRef={popupRef}
          symbol={symbol}
          pairFocus={pairFocus}
          displayNSigFigs={displayNSigFigs}
        />,
        overlayHost(),
      )}
    </>
  );
}
