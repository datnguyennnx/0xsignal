import { useMemo } from "react";
import type { OrderbookData } from "@/core/utils/hyperliquid";
import { useTradeUIStore, type OrderbookView } from "@/stores/use-trade-ui-store";
import { useHyperliquidOrderbook, type TickSizeOption } from "./use-hyperliquid-orderbook";
import { useOrderbookPrecision } from "./use-orderbook-precision";
import { hasRenderableBook, resolveBookDisplayNSigFigs } from "../utils/orderbook-widget-shared";

type OrderbookWidgetView =
  | { status: "loading"; displayNSigFigs: number }
  | { status: "empty"; displayNSigFigs: number }
  | { status: "error"; description: string; displayNSigFigs: number }
  | { status: "ready"; orderbook: OrderbookData; displayNSigFigs: number };

interface OrderbookWidgetViewInput {
  orderbook: OrderbookData | undefined;
  error: string | null;
  effectiveNSigFigs: number | null;
}

export function deriveOrderbookWidgetView({
  orderbook,
  error,
  effectiveNSigFigs,
}: OrderbookWidgetViewInput): OrderbookWidgetView {
  const displayNSigFigs = resolveBookDisplayNSigFigs(effectiveNSigFigs);
  const hasBookData = hasRenderableBook(orderbook);

  if (error !== null && (!orderbook || !hasBookData)) {
    return { status: "error", description: error, displayNSigFigs };
  }
  if (orderbook === undefined) {
    return { status: "loading", displayNSigFigs };
  }
  if (!hasBookData) {
    return { status: "empty", displayNSigFigs };
  }
  return { status: "ready", orderbook, displayNSigFigs };
}

interface OrderbookWidgetControls {
  orderbookView: OrderbookView;
  setOrderbookView: (view: OrderbookView) => void;
  effectiveNSigFigs: number | null;
  scalingOptions: TickSizeOption[];
  handleNSigFigsChange: (value: number) => void;
  retry: () => void;
}

type OrderbookWidgetModel = OrderbookWidgetControls & OrderbookWidgetView;

export function useOrderbookWidget(symbol: string, view?: OrderbookView): OrderbookWidgetModel {
  const nSigFigs = useTradeUIStore((s) => s.nSigFigs);
  const storedView = useTradeUIStore((s) => s.orderbookView);
  const setOrderbookView = useTradeUIStore((s) => s.setOrderbookView);
  const orderbookView = view ?? storedView;

  const orderbookHookOptions = useMemo(() => ({ controlledNSigFigs: nSigFigs }), [nSigFigs]);
  const { orderbook, error, retry } = useHyperliquidOrderbook(symbol, true, orderbookHookOptions);
  const { effectiveNSigFigs, scalingOptions, handleNSigFigsChange } = useOrderbookPrecision(
    symbol,
    orderbook,
  );

  const derived = useMemo(
    () => deriveOrderbookWidgetView({ orderbook, error, effectiveNSigFigs }),
    [orderbook, error, effectiveNSigFigs],
  );

  return useMemo<OrderbookWidgetModel>(() => {
    const controls: OrderbookWidgetControls = {
      orderbookView,
      setOrderbookView,
      effectiveNSigFigs,
      scalingOptions,
      handleNSigFigsChange,
      retry,
    };

    if (derived.status === "error") {
      return {
        ...controls,
        status: "error",
        description: derived.description,
        displayNSigFigs: derived.displayNSigFigs,
      };
    }
    if (derived.status === "ready") {
      return {
        ...controls,
        status: "ready",
        orderbook: derived.orderbook,
        displayNSigFigs: derived.displayNSigFigs,
      };
    }
    if (derived.status === "empty") {
      return { ...controls, status: "empty", displayNSigFigs: derived.displayNSigFigs };
    }
    return { ...controls, status: derived.status, displayNSigFigs: derived.displayNSigFigs };
  }, [
    derived,
    orderbookView,
    setOrderbookView,
    effectiveNSigFigs,
    scalingOptions,
    handleNSigFigsChange,
    retry,
  ]);
}
