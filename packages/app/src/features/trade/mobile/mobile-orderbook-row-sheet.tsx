import { MobileSheet } from "@/components/ui/sheet";
import { formatPriceWithNSigFigs, formatSize } from "@/core/utils/formatters";
import type { OrderbookRowSelection } from "../components/orderbook-depth";

interface MobileOrderbookRowSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  symbol: string;
  row: OrderbookRowSelection | null;
  nSigFigs: number;
}

function SheetField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-inline">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className="type-data tabular-nums font-medium">{value}</dd>
    </div>
  );
}

export function MobileOrderbookRowSheet({
  open,
  onOpenChange,
  symbol,
  row,
  nSigFigs,
}: MobileOrderbookRowSheetProps) {
  const side = row?.side === "ask" ? "Ask" : "Bid";

  return (
    <MobileSheet
      open={open}
      onOpenChange={onOpenChange}
      title={row === null ? "Order book level" : `${side} · ${symbol.toUpperCase()}`}
      detent="compact"
    >
      {row !== null && (
        <dl className="flex flex-col gap-stack py-1">
          <SheetField label="Price" value={formatPriceWithNSigFigs(row.price, nSigFigs)} />
          <SheetField label="Size" value={formatSize(row.size)} />
          <SheetField label="Total" value={formatSize(row.total)} />
          <SheetField label="Depth" value={`${row.depthPercent}%`} />
        </dl>
      )}
    </MobileSheet>
  );
}
