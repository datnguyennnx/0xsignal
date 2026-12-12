import type { ReactNode } from "react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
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
    <div className="flex items-center justify-between gap-inline">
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

  return (
    <article
      data-mobile-position
      className="flex flex-col gap-1 border-b border-border/40 py-2 last:border-0"
    >
      <header className="flex items-center justify-between gap-inline">
        <Link to={`/trade/${position.coin}`} className="type-control font-medium text-foreground">
          {position.coin}
        </Link>
        <PosDirLabel szi={position.szi} />
      </header>

      <dl className="flex flex-col gap-0.5">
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
        <div className="flex gap-inline pt-1">
          {onCloseMarket !== undefined && (
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => {
                onCloseMarket(position.coin, position.szi, display.side === "long");
              }}
            >
              Close Market
            </Button>
          )}
          {onCloseLimit !== undefined && (
            <Button
              type="button"
              variant="outline"
              className="flex-1"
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
    </article>
  );
}
