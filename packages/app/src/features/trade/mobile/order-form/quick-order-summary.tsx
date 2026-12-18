import { cn } from "cn";

import { canPlace } from "@/features/trade/components/order-form-derivations";
import { useOrderFormController } from "@/features/trade/components/order-form-controller-context";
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

  // The account gate below the form owns the connect/sign-in action.
  if (ownAddress === undefined || !isAuthenticated) return null;

  const orderCanPlace = canPlace({ signingDisabled, size, usablePrice, orderType, price });
  const buy = side === "buy";
  const label = isPending ? "Placing Order..." : `${buy ? "Buy" : "Sell"} ${normalizedSymbol}`;

  return (
    <div className="flex w-full min-w-0 flex-col pt-1">
      <button
        type="button"
        onClick={handlePlaceOrder}
        disabled={!orderCanPlace || isPending}
        className={cn(
          "motion-control press focus-ring hit-area inline-flex h-[40px] w-full min-w-0 items-center justify-center rounded-full px-3 text-[length:var(--text-title)] font-semibold disabled:pointer-events-none disabled:opacity-(--state-disabled-opacity)",
          buy
            ? "bg-trade-up text-trade-up-foreground hover:bg-trade-up/90"
            : "bg-trade-down text-trade-down-foreground hover:bg-trade-down/90",
        )}
      >
        {label}
      </button>
    </div>
  );
}
