import { memo, useState, useCallback, useEffect, useRef } from "react";
import { type OrderbookView } from "@/stores/use-trade-ui-store";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Surface } from "@/components/surface/surface";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type PopupData } from "../utils/orderbook-utils";
import { useOrderbookWidget } from "../hooks/use-orderbook-widget";
import { OrderbookToolbar } from "./orderbook-toolbar";
import {
  OrderbookColumnHeader,
  OrderbookDepth,
  OrderbookPlaceholder,
  type OrderbookHoverRect,
  type OrderbookPopupAnchor,
} from "./orderbook-depth";
import { OrderbookTrades } from "./orderbook-trades";

interface OrderbookWidgetProps {
  symbol: string;
  showViewSwitch?: boolean;
  /** A surrounding switch owns Book/Trades; without it the panel falls back to the store. */
  view?: OrderbookView | undefined;
}

const ORDERBOOK_VIEW_OPTIONS = [
  { value: "book", label: "Book" },
  { value: "trades", label: "Trades" },
] as const;

function OrderbookError({ description, onRetry }: { description: string; onRetry: () => void }) {
  return (
    <Surface
      surfaceRole="card"
      radius="panel"
      className="relative isolate h-full flex flex-col p-panel"
    >
      <div role="alert" className="flex flex-1 min-h-0 items-center justify-center">
        <ErrorState
          title="Couldn't load order book"
          description={description}
          retryAction={onRetry}
          className="py-6"
        />
      </div>
    </Surface>
  );
}

const OrderbookWidgetComponent = ({
  symbol,
  showViewSwitch = true,
  view,
}: OrderbookWidgetProps) => {
  const widget = useOrderbookWidget(symbol, view);

  // Base/quote denomination toggle. Resets on mount via key={symbol} in parent.
  const [pairFocus, setPairFocus] = useState("base");

  const [hoverTarget, setHoverTarget] = useState<PopupData | null>(null);
  const [popupAnchor, setPopupAnchor] = useState<OrderbookPopupAnchor | null>(null);
  const [hoveredIndex, setHoveredIndex] = useState<{ side: "bid" | "ask"; index: number } | null>(
    null,
  );

  const positionPopup = useCallback((hover: OrderbookHoverRect) => {
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const panelRect = hover.panelRect;
    const bounds =
      panelRect === null
        ? { top: 0, left: 0, right: viewportWidth, bottom: viewportHeight }
        : {
            top: Math.max(panelRect.top, 0),
            left: Math.max(panelRect.left, 0),
            right: Math.min(panelRect.right, viewportWidth),
            bottom: Math.min(panelRect.bottom, viewportHeight),
          };
    if (bounds.right <= bounds.left || bounds.bottom <= bounds.top) {
      setPopupAnchor(null);
      return;
    }
    setPopupAnchor({ rowRect: hover.rowRect, bounds, viewportWidth });
  }, []);

  const popupOpenRef = useRef(false);

  const clearPopup = useCallback(() => {
    if (!popupOpenRef.current) return;
    popupOpenRef.current = false;
    setHoverTarget(null);
    setPopupAnchor(null);
    setHoveredIndex(null);
  }, []);

  useEffect(() => {
    window.addEventListener("scroll", clearPopup, { passive: true, capture: true });
    window.addEventListener("resize", clearPopup);
    window.addEventListener("blur", clearPopup);
    return () => {
      window.removeEventListener("scroll", clearPopup, { capture: true });
      window.removeEventListener("resize", clearPopup);
      window.removeEventListener("blur", clearPopup);
    };
  }, [clearPopup]);

  const handleHover = useCallback(
    (data: PopupData | null, index?: number, hover?: OrderbookHoverRect) => {
      if (!data || index === undefined || hover === undefined) {
        clearPopup();
        return;
      }
      popupOpenRef.current = true;
      setHoverTarget({ side: data.side, price: data.price, size: data.size, total: data.total });
      setHoveredIndex({ side: data.side, index });
      positionPopup(hover);
    },
    [clearPopup, positionPopup],
  );

  if (widget.status === "error") {
    return <OrderbookError description={widget.description} onRetry={widget.retry} />;
  }

  if (widget.status === "loading") {
    return <OrderbookPlaceholder pairFocus={pairFocus} />;
  }

  if (widget.status === "empty") {
    return (
      <Surface
        surfaceRole="card"
        radius="panel"
        className="relative isolate h-full flex flex-col p-panel"
      >
        <EmptyState title="No order book data" description="Waiting for the book to populate." />
      </Surface>
    );
  }

  const {
    orderbook,
    orderbookView,
    setOrderbookView,
    effectiveNSigFigs,
    scalingOptions,
    handleNSigFigsChange,
    displayNSigFigs,
  } = widget;

  return (
    <Surface
      surfaceRole="card"
      radius="panel"
      data-orderbook-panel
      className="orderbook-widget relative isolate panel-contain h-full flex flex-col p-panel gap-inline"
    >
      {(showViewSwitch || orderbookView === "book") && (
        <div className="flex shrink-0 flex-col gap-inline">
          {showViewSwitch && (
            <Tabs
              value={orderbookView}
              onValueChange={(value: unknown) => {
                if (value === "book" || value === "trades") setOrderbookView(value);
              }}
              className="shrink-0"
            >
              <TabsList variant="line" aria-label="Order book view" className="w-full">
                {ORDERBOOK_VIEW_OPTIONS.map((option) => (
                  <TabsTrigger
                    key={option.value}
                    value={option.value}
                    variant="text"
                    className="flex-1 px-1 type-label tracking-(--tracking-label)"
                  >
                    {option.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}

          {orderbookView === "book" && (
            <OrderbookToolbar
              symbol={symbol}
              pairFocus={pairFocus}
              onPairFocusChange={setPairFocus}
              currentNSigFigs={effectiveNSigFigs}
              onNSigFigsChange={handleNSigFigsChange}
              scalingOptions={scalingOptions}
            />
          )}
        </div>
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col @container">
        {orderbookView === "book" ? (
          <>
            <OrderbookColumnHeader pairFocus={pairFocus} />

            <OrderbookDepth
              symbol={symbol}
              orderbook={orderbook}
              pairFocus={pairFocus}
              effectiveNSigFigs={effectiveNSigFigs}
              hoveredIndex={hoveredIndex}
              hoverTarget={hoverTarget}
              popupAnchor={popupAnchor}
              onHover={handleHover}
            />
          </>
        ) : (
          <OrderbookTrades symbol={symbol} displayNSigFigs={displayNSigFigs} />
        )}
      </div>
    </Surface>
  );
};

export const OrderbookWidget = memo(
  OrderbookWidgetComponent,
  (prev, next) =>
    prev.symbol === next.symbol &&
    prev.showViewSwitch === next.showViewSwitch &&
    prev.view === next.view,
);
