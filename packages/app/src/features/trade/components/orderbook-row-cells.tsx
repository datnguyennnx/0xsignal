import { type CSSProperties } from "react";

interface FormattedRowValues {
  formattedPrice: string;
  formattedSize: string;
  formattedTotal: string;
}

export interface OrderRowCellsProps {
  price: number;
  side: "bid" | "ask";
  isInRange: boolean;
  depthStyle: CSSProperties;
  formatted: FormattedRowValues;
}

/**
 * Returns a fragment rather than a wrapper: the three columns must stay direct
 * children of the row button or the flex-1 alignment breaks.
 */
export function OrderRowCells({
  price,
  side,
  isInRange,
  depthStyle,
  formatted,
}: OrderRowCellsProps) {
  return (
    <>
      {/* The row owns the stacking context; the two paint layers sit behind its text. */}
      {price > 0 && (
        <div
          className={`absolute inset-y-0 right-0 -z-10 opacity-(--depth-fill-opacity) pointer-events-none ${
            side === "bid" ? "bg-trade-up" : "bg-trade-down"
          }`}
          style={depthStyle}
        />
      )}
      {isInRange && (
        <div className="absolute inset-0 -z-10 pointer-events-none bg-foreground/5 dark:bg-foreground/10" />
      )}
      <span
        className={`min-w-0 flex-1 truncate type-data font-medium tabular-nums ${
          price === 0
            ? "text-muted-foreground"
            : side === "bid"
              ? "text-(--book-up-ink)"
              : "text-(--book-down-ink)"
        }`}
      >
        {formatted.formattedPrice}
      </span>
      <span className="hidden min-w-0 flex-1 truncate text-right type-data tabular-nums text-foreground @min-[10rem]:block">
        {formatted.formattedSize}
      </span>
      <span className="min-w-0 flex-1 truncate text-right type-data tabular-nums text-foreground">
        {formatted.formattedTotal}
      </span>
    </>
  );
}
