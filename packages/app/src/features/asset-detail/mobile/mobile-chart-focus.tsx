import type { ReactNode } from "react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";

type EntrySide = "buy" | "sell";

interface MobileChartFocusProps {
  readonly focus: boolean;
  readonly symbol: string;
  readonly tradingAvailable: boolean;
  readonly header: ReactNode;
  readonly chart: ReactNode;
  readonly orderbook: ReactNode;
  readonly quickOrder: ReactNode;
  readonly account: ReactNode;
  readonly onOpenEntry: (side: EntrySide) => void;
}

/** ~42dvh keeps the chart primary without pushing the split and account off the first screen. */
const CHART_STANDARD_HEIGHT = "h-[clamp(15rem,42dvh,26rem)]";
const BOOK_STANDARD_HEIGHT = "h-[clamp(16rem,32dvh,24rem)]";
const BOOK_FOCUS_HEIGHT = "h-[clamp(18rem,36dvh,28rem)]";

const FOCUS_BAR_CLASS = cn(
  "fixed inset-x-0 bottom-0",
  "z-(--z-bar) grid grid-cols-2 gap-1 border-t border-border/60",
  "bg-(--surface-fill) px-(--app-page-pad) pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))] backdrop-blur-(--material-blur)",
);

export function MobileChartFocus({
  focus,
  symbol,
  tradingAvailable,
  header,
  chart,
  orderbook,
  quickOrder,
  account,
  onOpenEntry,
}: MobileChartFocusProps) {
  return (
    <>
      {header}

      <div className={cn("min-h-0 w-full shrink-0", focus ? undefined : CHART_STANDARD_HEIGHT)}>
        {chart}
      </div>

      <div
        data-trade-split="orderbook-quick-order"
        className={cn(
          "grid shrink-0 gap-1",
          focus ? "grid-cols-1" : "grid-cols-2 items-start max-[22rem]:grid-cols-1",
        )}
      >
        {tradingAvailable ? (
          <>
            <div className={cn("min-w-0", focus ? BOOK_FOCUS_HEIGHT : BOOK_STANDARD_HEIGHT)}>
              {orderbook}
            </div>
            <div hidden={focus} className="min-w-0">
              {quickOrder}
            </div>
          </>
        ) : (
          <p className="col-span-full type-body text-muted-foreground">
            Trading isn&apos;t available for {symbol}.
          </p>
        )}
      </div>

      <div hidden={focus} className="shrink-0">
        {account}
      </div>

      {tradingAvailable && (
        <fieldset
          aria-label="Quick order"
          data-testid={focus ? "chart-focus-quick-bar" : undefined}
          className={cn("min-w-0 grid grid-cols-2 gap-1", focus ? FOCUS_BAR_CLASS : "shrink-0")}
        >
          <Button
            type="button"
            variant="outline"
            className="text-gain"
            onClick={() => {
              onOpenEntry("buy");
            }}
          >
            Buy
          </Button>
          <Button
            type="button"
            variant="outline"
            className="text-loss"
            onClick={() => {
              onOpenEntry("sell");
            }}
          >
            Sell
          </Button>
        </fieldset>
      )}
    </>
  );
}
