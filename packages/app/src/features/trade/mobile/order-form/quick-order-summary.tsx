import { cn } from "cn";

import { CONNECT_WALLET_KEYS, openConnectWallet } from "@/components/connect-wallet-loader";
import { canPlace } from "@/features/trade/components/order-form-derivations";
import { useOrderFormController } from "@/features/trade/components/order-form-controller";
import { useOwnAddress } from "@/hooks/use-effective-address";
import { useAuthStore } from "@/stores/use-auth-store";

export function MobileQuickOrderSummary() {
  const {
    signingDisabled,
    size,
    usablePrice,
    orderType,
    price,
    side,
    normalizedSymbol,
    isPending,
    handlePlaceOrder,
  } = useOrderFormController();

  const ownAddress = useOwnAddress();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const orderCanPlace = canPlace({ signingDisabled, size, usablePrice, orderType, price });
  const gated = ownAddress === undefined || !isAuthenticated;
  const buy = side === "buy";

  const label = isPending
    ? "Placing Order..."
    : ownAddress === undefined
      ? "Connect Wallet"
      : isAuthenticated
        ? `${buy ? "Buy" : "Sell"} ${normalizedSymbol}`
        : "Sign In";

  return (
    <div className="flex w-full min-w-0 flex-col border-t border-border/40 pt-2">
      <button
        type="button"
        onClick={
          gated
            ? () => {
                openConnectWallet(CONNECT_WALLET_KEYS.tradeOrderForm);
              }
            : handlePlaceOrder
        }
        disabled={!gated && (!orderCanPlace || isPending)}
        className={cn(
          "motion-control press focus-ring hit-area inline-flex h-[48px] min-h-[48px] w-full min-w-0 items-center justify-center rounded-full px-3 text-[14px] font-semibold disabled:pointer-events-none disabled:opacity-(--state-disabled-opacity)",
          buy
            ? "bg-gain text-gain-foreground hover:bg-gain/90"
            : "bg-loss text-loss-foreground hover:bg-loss/90",
        )}
      >
        {label}
      </button>
    </div>
  );
}
