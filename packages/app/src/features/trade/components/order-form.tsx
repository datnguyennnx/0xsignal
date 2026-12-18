import { cn } from "cn";

import { Surface } from "@/components/surface/surface";
import { canPlace } from "./order-form-derivations";
import { OrderFormControllerProvider } from "./order-form-controller";
import {
  useOptionalOrderFormController,
  useOrderFormController,
} from "./order-form-controller-context";
import { OrderFormPanel } from "./order-form-panel";
import { OrderFormSummary } from "./order-form-summary";

interface OrderFormProps {
  symbol: string;
  assetIndex: number;
  markPrice?: number;
  /** `flow` lets the page scroll the form and pin the CTA to the region's scrollport. */
  variant?: "fill" | "flow";
}

export function OrderForm({ symbol, assetIndex, markPrice = 0, variant = "fill" }: OrderFormProps) {
  const controller = useOptionalOrderFormController();

  if (controller === null) {
    return (
      <OrderFormControllerProvider symbol={symbol} assetIndex={assetIndex} markPrice={markPrice}>
        <OrderFormCard variant={variant} />
      </OrderFormControllerProvider>
    );
  }

  return <OrderFormCard variant={variant} />;
}

interface OrderFormCardProps {
  variant: "fill" | "flow";
}

function OrderFormCard({ variant }: OrderFormCardProps) {
  const {
    orderValue,
    marginRequired,
    safeSizeAsset,
    signingDisabled,
    size,
    usablePrice,
    orderType,
    price,
    isPending,
    handlePlaceOrder,
  } = useOrderFormController();

  const orderCanPlace = canPlace({ signingDisabled, size, usablePrice, orderType, price });

  return (
    <Surface
      surfaceRole="card"
      radius="panel"
      className={cn("min-w-0 flex flex-col", variant === "fill" && "h-full min-h-0")}
    >
      <div
        className={cn(
          "flex min-h-0 flex-col gap-stack p-panel-rail pb-0! @container",
          variant === "fill" && "flex-1 overflow-y-auto",
        )}
      >
        <OrderFormPanel showSummary={false} />
      </div>

      <div
        className={cn(
          "shrink-0 p-panel-rail @container",
          variant === "flow" && "sticky bottom-0 z-(--z-local) bg-(--content-fill)",
        )}
      >
        <OrderFormSummary
          orderValue={orderValue}
          marginRequired={marginRequired}
          sizeAsset={safeSizeAsset}
          canPlace={orderCanPlace}
          isPending={isPending}
          onPlaceOrder={handlePlaceOrder}
        />
      </div>
    </Surface>
  );
}
