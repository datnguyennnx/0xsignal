import { formatAxis, formatCompactUsd } from "@/core/utils/formatters";
import { QUOTE_ASSET } from "@/core/utils/hyperliquid";
import { useOrderFormController } from "@/features/trade/components/order-form-controller-context";

export function MobileOrderSummary() {
  const { orderValue, marginRequired, safeSizeAsset } = useOrderFormController();
  const orderValueLabel =
    orderValue > 0
      ? safeSizeAsset === QUOTE_ASSET
        ? formatCompactUsd(orderValue)
        : `${formatAxis(orderValue)} ${safeSizeAsset}`
      : "—";

  return (
    <div className="flex w-full min-w-0 flex-col gap-1 type-label">
      <div className="flex min-w-0 items-baseline justify-between gap-inline">
        <span className="shrink-0 text-muted-foreground">Order value</span>
        <span className="min-w-0 whitespace-nowrap text-right tabular-nums text-foreground">
          {orderValueLabel}
        </span>
      </div>
      <div className="flex min-w-0 items-baseline justify-between gap-inline">
        <span className="shrink-0 text-muted-foreground">Margin required</span>
        <span className="whitespace-nowrap tabular-nums text-foreground">
          {marginRequired > 0 ? formatCompactUsd(marginRequired) : "—"}
        </span>
      </div>
    </div>
  );
}
