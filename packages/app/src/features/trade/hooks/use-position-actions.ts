import { useCallback, useRef } from "react";
import { useOpenOrders } from "./use-user-data";
import { useCancelOrdersMutation } from "./use-cancel-orders-mutation";
import { usePlaceOrder } from "./use-place-order";
import { useHyperliquidMeta } from "./use-hyperliquid-meta";
import { formatOrderSize } from "../utils/trade-math";
import { handleUnauthenticated } from "./handle-unauthenticated";
import { CONNECT_WALLET_KEYS } from "@/stores/use-app-store";
import { toast } from "sonner";

interface UsePositionActionsParams {
  signingDisabled: boolean;
}

export function usePositionActions({ signingDisabled }: UsePositionActionsParams) {
  const { data: openOrders } = useOpenOrders(!signingDisabled);
  const cancelOrdersMutation = useCancelOrdersMutation();
  const { getPrecision } = useHyperliquidMeta();

  const handlePlaceOrderError = useCallback((err: Error) => {
    if (handleUnauthenticated(err, CONNECT_WALLET_KEYS.tradePositionManagement)) return;
    toast.error(err.message);
  }, []);
  const placeOrderMutation = usePlaceOrder(handlePlaceOrderError);
  const closeMarketInFlight = useRef(false);

  const handleCancelOrder = useCallback(
    (coin: string, oid: number) => {
      if (signingDisabled) return;
      cancelOrdersMutation.mutate(
        { cancels: [{ symbol: coin, orderId: oid }] },
        {
          onError: (err) => {
            handleUnauthenticated(err, CONNECT_WALLET_KEYS.tradePositionManagement);
          },
        },
      );
    },
    [cancelOrdersMutation, signingDisabled],
  );

  const handleCancelAllConfirm = () => {
    if (signingDisabled) return false;
    if (!openOrders || openOrders.length === 0) return false;
    const cancels = openOrders.map((o) => ({ symbol: o.coin, orderId: o.oid }));
    cancelOrdersMutation.mutate(
      { cancels },
      {
        onError: (err) => {
          handleUnauthenticated(err, CONNECT_WALLET_KEYS.tradePositionManagement);
        },
      },
    );
    return true;
  };

  const handleCloseMarket = useCallback(
    (coin: string, size: string, isLong: boolean) => {
      if (signingDisabled || closeMarketInFlight.current || placeOrderMutation.isPending) return;
      const { szDecimals } = getPrecision(coin);
      const absSz = Math.abs(Number(size));
      const formattedSz = formatOrderSize(absSz, szDecimals);
      closeMarketInFlight.current = true;
      placeOrderMutation.mutate(
        {
          orders: [
            {
              symbol: coin,
              side: isLong ? "sell" : "buy",
              quantity: formattedSz,
              price: "0",
              reduceOnly: true,
              orderType: { kind: "limit", timeInForce: "FrontendMarket" },
            },
          ],
          grouping: "na",
        },
        {
          onSettled: () => {
            closeMarketInFlight.current = false;
          },
        },
      );
    },
    [getPrecision, placeOrderMutation, signingDisabled],
  );

  const submitCloseLimit = useCallback(
    ({
      coin,
      isLong,
      price,
      size,
    }: {
      coin: string;
      isLong: boolean;
      price: string;
      size: string;
    }) => {
      if (signingDisabled) return false;
      placeOrderMutation.mutate({
        orders: [
          {
            symbol: coin,
            side: isLong ? "sell" : "buy",
            quantity: size,
            price,
            reduceOnly: true,
            orderType: { kind: "limit", timeInForce: "GTC" },
          },
        ],
        grouping: "na",
      });
      return true;
    },
    [placeOrderMutation, signingDisabled],
  );

  return {
    handleCancelOrder,
    handleCancelAllConfirm,
    handleCloseMarket,
    submitCloseLimit,
    isCancelPending: cancelOrdersMutation.isPending,
    isPlacePending: placeOrderMutation.isPending,
  };
}
