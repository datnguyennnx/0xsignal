import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { MobileSheet } from "@/components/ui/sheet";
import { formatPrice, formatSize } from "@/core/utils/formatters";
import { useStoredMidPrice } from "@/stores/use-market-data-store";

import { TpSlCell, type PositionRow } from "../components/positions-table";
import { PnLDisplay, PosDirLabel } from "../components/shared-table-components";
import { derivePositionDisplay } from "../lib/position-display";

interface MobilePositionCardProps {
  position: PositionRow["position"];
  tpSl?: { tp: string | null; sl: string | null } | undefined;
  readOnly?: boolean;
  onCloseMarket?: ((coin: string, size: string, isLong: boolean) => void) | undefined;
  onCloseLimit?:
    | ((position: { coin: string; sz: number; isLong: boolean; markPx: number }) => void)
    | undefined;
}

function CardField({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-inline py-1">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className="type-data tabular-nums font-medium">{value}</dd>
    </div>
  );
}

export function MobilePositionCard({
  position,
  tpSl,
  readOnly = false,
  onCloseMarket,
  onCloseLimit,
}: MobilePositionCardProps) {
  const liveMid = useStoredMidPrice(position.coin);
  const display = derivePositionDisplay(position, {
    markPrice: { kind: "live", liveMid },
    liquidation: "positive",
  });
  const showActions = !readOnly && (onCloseMarket !== undefined || onCloseLimit !== undefined);

  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const closeSubmittedRef = useRef(false);

  const openCloseConfirm = (): void => {
    closeSubmittedRef.current = false;
    setCloseConfirmOpen(true);
  };

  const confirmCloseMarket = (): void => {
    if (closeSubmittedRef.current || onCloseMarket === undefined) return;
    closeSubmittedRef.current = true;
    setCloseConfirmOpen(false);
    onCloseMarket(position.coin, position.szi, display.side === "long");
  };

  const closeSize = `${formatSize(display.absoluteSize)} ${position.coin}`;

  return (
    <article data-mobile-position className="flex flex-col gap-1.5 py-2 first:pt-0 last:pb-0">
      <header className="flex items-baseline justify-between gap-inline">
        <Link to={`/trade/${position.coin}`} className="type-control font-semibold text-foreground">
          {position.coin}
        </Link>
        <span className="type-label font-medium">
          <PosDirLabel szi={position.szi} />
        </span>
      </header>

      <dl className="flex flex-col divide-y divide-border/30">
        <CardField label="Size" value={`${formatSize(display.absoluteSize)} ${position.coin}`} />
        <CardField label="Entry" value={formatPrice(display.entryPrice)} />
        <CardField
          label="Mark"
          value={display.markPrice === null ? "—" : formatPrice(display.markPrice)}
        />
        <CardField
          label="Liq. Price"
          value={display.liquidationPrice === null ? "—" : formatPrice(display.liquidationPrice)}
        />
        <CardField
          label="uPnL (ROE)"
          value={<PnLDisplay usd={display.unrealizedPnl} pct={display.roePercent} />}
        />
        <CardField label="TP/SL" value={<TpSlCell tpSl={tpSl} />} />
      </dl>

      {showActions && (
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          {onCloseMarket !== undefined && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                openCloseConfirm();
              }}
            >
              Close Market
            </Button>
          )}
          {onCloseLimit !== undefined && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onCloseLimit({
                  coin: position.coin,
                  sz: display.absoluteSize,
                  isLong: display.side === "long",
                  markPx: display.markPrice ?? display.impliedMarkPrice,
                });
              }}
            >
              Close Limit
            </Button>
          )}
        </div>
      )}
      {onCloseMarket !== undefined && (
        <MobileSheet
          open={closeConfirmOpen}
          onOpenChange={setCloseConfirmOpen}
          title={`Close ${position.coin} position`}
          description={`Submits a reduce-only market order closing your ${display.side} position of ${closeSize}.`}
          detent="compact"
          dismissible={false}
        >
          <div className="flex flex-col gap-(--control-gap) pb-2">
            <Button
              type="button"
              variant="destructive"
              className="hit-area h-(--action-h)! w-full font-medium"
              onClick={confirmCloseMarket}
            >
              Confirm Close
            </Button>
            <Button
              type="button"
              variant="outline"
              className="hit-area h-(--action-h)! w-full font-medium"
              onClick={() => {
                setCloseConfirmOpen(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </MobileSheet>
      )}
    </article>
  );
}
