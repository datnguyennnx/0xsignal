import { formatSignedPercent, formatSignedUsd } from "@/core/utils/formatters";
import { TabsTrigger } from "@/components/ui/tabs";
import { TableHeader, TableRow, TableHead } from "@/components/ui/table";
import { cHead, cHeadNum } from "../utils/orderbook-table-classes";
import type { ReactNode } from "react";

export { TableEmptyRow } from "@/components/table-empty-row";
export { resolveRowStatus } from "@/components/table-empty-row-logic";

/**
 * One label/value line for the account and order summaries: the label recedes,
 * the value is tabular so columns of numbers line up.
 */
export function FieldRow({
  label,
  value,
  valueClassName = "type-label tabular-nums text-foreground",
}: {
  label: ReactNode;
  value: ReactNode;
  valueClassName?: string;
}) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="type-label text-muted-foreground">{label}</span>
      <span className={valueClassName}>{value}</span>
    </div>
  );
}

/** Shared fill-history column header: Time, Coin, Direction, Price, Size, Trade Value, Fee, Closed PNL. */
export function FillHistoryTableHeader() {
  return (
    <TableHeader>
      <TableRow>
        <TableHead className={cHead}>Time</TableHead>
        <TableHead className={`${cHead} font-medium`}>Coin</TableHead>
        <TableHead className={cHead}>Direction</TableHead>
        <TableHead className={cHeadNum}>Price</TableHead>
        <TableHead className={cHeadNum}>Size</TableHead>
        <TableHead className={cHeadNum}>Trade Value</TableHead>
        <TableHead className={cHeadNum}>Fee</TableHead>
        <TableHead className={cHeadNum}>Closed PNL</TableHead>
      </TableRow>
    </TableHeader>
  );
}

/** Directional label, shows "Close Short/Long" when reduceOnly. */
export function DirLabel({
  side,
  reduceOnly,
}: {
  side: "A" | "B";
  reduceOnly?: boolean | undefined;
}) {
  if (reduceOnly === true) {
    return (
      <span className={side === "B" ? "text-trade-up" : "text-trade-down"}>
        {side === "B" ? "Close Short" : "Close Long"}
      </span>
    );
  }
  return (
    <span className={side === "B" ? "text-trade-up" : "text-trade-down"}>
      {side === "B" ? "Long" : "Short"}
    </span>
  );
}

export function PosDirLabel({ szi }: { szi: string }) {
  const long = Number(szi) >= 0;
  const tone = long ? "text-trade-up" : "text-trade-down";
  return <span className={tone}>{long ? "Long" : "Short"}</span>;
}

/** Direction label from HL API `dir` field ("Open Long", "Close Short", etc.). */
export function DirDisplay({ dir }: { dir?: string | null | undefined }) {
  if (dir === undefined || dir === null || dir === "")
    return <span className="text-muted-foreground">—</span>;
  const isLong = dir.toLowerCase().includes("long");
  return <span className={isLong ? "text-trade-up" : "text-trade-down"}>{dir}</span>;
}

/**
 * Renders a formatted PnL value with both USD amount and ROE percentage.
 */
export function PnLDisplay({ usd, pct }: { usd: number; pct: number }) {
  const isPositive = usd >= 0;
  return (
    <span className={`${isPositive ? "text-gain" : "text-loss"} tabular-nums`}>
      {formatSignedUsd(usd)} ({formatSignedPercent(pct)})
    </span>
  );
}

/**
 * A custom TabsTrigger styled as a flat text label with an active
 * underline indicator. Optionally displays a count badge.
 */
export function TabTrigger({
  value,
  count,
  children,
}: {
  value: string;
  count?: number | undefined;
  children: ReactNode;
}) {
  return (
    <TabsTrigger value={value} variant="text" className="relative">
      {children}
      {count !== undefined && count > 0 && (
        <span className="type-data text-muted-foreground font-normal tabular-nums">({count})</span>
      )}
    </TabsTrigger>
  );
}
