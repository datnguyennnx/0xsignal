import {
  NULL_PLACEHOLDER,
  formatCompactUsd,
  formatFundingPercent,
  formatPrice,
  formatSignedPercent,
  formatSize,
} from "@/core/utils/formatters";
import type { LiveCells } from "../lib/format-trade-rows";
import type { MarketRowData } from "../lib/market-row-data";
import type { CategoryTab } from "./trade-dropdown";

type MarketKind = MarketRowData["marketType"];

interface ColumnShape {
  readonly id: string;
  readonly label: string;
  readonly align: "left" | "right";
  readonly fr: number;
  readonly markets: readonly MarketKind[];
  readonly render: (row: MarketRowData) => string;
  readonly live?: (live: LiveCells) => string;
  readonly cache?: boolean;
  readonly tone?: "sign" | "muted" | "muted-label";
  readonly badges?: boolean;
}

const COLUMN_DESCRIPTOR = [
  {
    id: "symbol",
    label: "Market",
    align: "left",
    fr: 2,
    markets: ["perp", "spot"],
    render: (row: MarketRowData) => row.displaySymbol,
    cache: true,
    badges: true,
  },
  {
    id: "price",
    label: "Last Price",
    align: "right",
    fr: 1,
    markets: ["perp", "spot"],
    render: (row: MarketRowData) => formatPrice(row.markPx, row.pxDecimals),
    live: (live: LiveCells) => live.price,
  },
  {
    id: "change",
    label: "24h Change",
    align: "right",
    fr: 1.2,
    markets: ["perp", "spot"],
    render: (row: MarketRowData) => formatSignedPercent(row.changePct),
    live: (live: LiveCells) => live.change,
    tone: "sign",
  },
  {
    id: "funding",
    label: "8h Funding",
    align: "right",
    fr: 1,
    markets: ["perp"],
    render: (row: MarketRowData) => formatFundingPercent(row.funding),
    live: (live: LiveCells) => live.funding,
    tone: "sign",
  },
  {
    id: "volume",
    label: "Volume",
    align: "right",
    fr: 1,
    markets: ["perp", "spot"],
    render: (row: MarketRowData) => formatCompactUsd(row.volumeUsd),
    live: (live: LiveCells) => live.volume,
    tone: "muted",
  },
  {
    id: "oi",
    label: "Open Interest",
    align: "right",
    fr: 1,
    markets: ["perp"],
    render: (row: MarketRowData) => formatSize(row.openInterest),
    live: (live: LiveCells) => live.openInterest,
    tone: "muted-label",
  },
  {
    id: "marketCap",
    label: "Market Cap",
    align: "right",
    fr: 1,
    markets: ["spot"],
    render: (row: MarketRowData) =>
      row.marketCapUsd > 0 ? formatCompactUsd(row.marketCapUsd) : NULL_PLACEHOLDER,
    cache: true,
    tone: "muted-label",
  },
] as const satisfies readonly ColumnShape[];

export type ColumnId = (typeof COLUMN_DESCRIPTOR)[number]["id"];

export interface ColumnDef extends ColumnShape {
  readonly id: ColumnId;
}

const COLUMN_BY_ID = new Map<ColumnId, ColumnDef>(
  COLUMN_DESCRIPTOR.map((column) => [column.id, column] as const),
);

const hasMarket = (column: ColumnShape, market: MarketKind): boolean =>
  column.markets.includes(market);

const COLUMNS_BY_MARKET: Record<MarketKind, ColumnDef[]> = {
  perp: COLUMN_DESCRIPTOR.filter((column) => hasMarket(column, "perp")),
  spot: COLUMN_DESCRIPTOR.filter((column) => hasMarket(column, "spot")),
};

export const CACHED_COLUMN_IDS: readonly ColumnId[] = COLUMN_DESCRIPTOR.filter(
  (column) => "cache" in column && column.cache,
).map((column) => column.id);

const CACHE_LIMIT = 4000;
const cellCache = new Map<string, string>();

export function formatMarketCell(row: MarketRowData, field: ColumnId, version: number): string {
  const column = COLUMN_BY_ID.get(field);
  if (column === undefined) return NULL_PLACEHOLDER;
  if (column.cache !== true) return column.render(row);

  const cacheKey = `${row.key}:${field}:${version}`;
  const cached = cellCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const value = column.render(row);
  if (cellCache.size >= CACHE_LIMIT) cellCache.clear();
  cellCache.set(cacheKey, value);
  return value;
}

export function getColumns(category: CategoryTab): ColumnDef[] {
  return category === "spot" ? COLUMNS_BY_MARKET.spot : COLUMNS_BY_MARKET.perp;
}

const NUMERIC_MIN_WIDTH = "4.5rem";

export function gridTemplate(cols: ColumnDef[]): string {
  return cols
    .map((c) => `minmax(${c.align === "left" ? "0" : NUMERIC_MIN_WIDTH}, ${c.fr}fr)`)
    .join(" ");
}
