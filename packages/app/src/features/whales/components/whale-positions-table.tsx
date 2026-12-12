import { memo, type JSX } from "react";
import { cn } from "cn";

import { useOpenCoin } from "@/components/app-side-panel-context";
import { Region } from "@/components/region";
import { preloadRoute } from "@/lib/preload-routes";
import { toneClass } from "@/lib/state-classes";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatCompactUsd,
  formatPrice,
  formatSignedPercent,
  formatSignedUsd,
  formatSize,
} from "@/core/utils/formatters";

import {
  useWhalePositionsSentinel,
  useWhalePositionsTable,
} from "../hooks/use-whale-positions-table";
import { whalePositionRowKey } from "../lib/coin-models";
import { WhalePositionFiltersBar } from "./whale-position-filters";
import {
  areWhaleRowPropsEqual,
  formatEntryTime,
  type WhalePositionRowProps,
} from "./whale-positions-table-format";

const CELL_CLASS = "px-3";

type ColumnRole = "text" | "num" | "addr";

const ROLE_CLASS: Record<ColumnRole, string> = {
  text: "col-text",
  num: "col-num",
  addr: "col-addr",
};

interface Column {
  id: string;
  label: string;
  role: ColumnRole;
  /** Skeleton bar width only; the column itself is sized by its header. */
  bar: string;
  lines: 1 | 2;
}

/** One descriptor drives the header, the skeleton and the body roles, so widths cannot drift. */
const COLUMNS: readonly Column[] = [
  { id: "rank", label: "#", role: "num", bar: "w-4", lines: 1 },
  { id: "user", label: "User", role: "addr", bar: "w-3/4", lines: 1 },
  { id: "asset", label: "Asset", role: "text", bar: "w-8", lines: 1 },
  { id: "side", label: "Side", role: "text", bar: "w-8", lines: 1 },
  { id: "position", label: "Position", role: "num", bar: "w-3/4", lines: 2 },
  { id: "pnl", label: "PnL", role: "num", bar: "w-3/4", lines: 2 },
  { id: "entry", label: "Entry Price", role: "num", bar: "w-3/4", lines: 1 },
  { id: "liquidation", label: "Liq. Price", role: "num", bar: "w-3/4", lines: 1 },
  { id: "margin", label: "Margin", role: "num", bar: "w-1/2", lines: 1 },
  { id: "mode", label: "Mode", role: "text", bar: "w-2/3", lines: 1 },
  { id: "funding", label: "Funding Fee", role: "num", bar: "w-3/4", lines: 1 },
  { id: "price", label: "Price", role: "num", bar: "w-3/4", lines: 1 },
  { id: "time", label: "Entry Time", role: "text", bar: "w-3/4", lines: 1 },
];

const SKELETON_ROW_KEYS = Array.from({ length: 8 }, (_, index) => `whale-row-${index}`);

interface WhalePositionsTableProps {
  onSelectWallet: (address: string) => void;
}

function TableColumnHeaders() {
  return (
    <TableHeader>
      <TableRow>
        {COLUMNS.map((column) => (
          <TableHead
            key={column.id}
            className={cn(
              ROLE_CLASS[column.role],
              "px-3 py-0 text-pretty",
              column.role === "num" && "whitespace-nowrap",
            )}
          >
            {column.label}
          </TableHead>
        ))}
      </TableRow>
    </TableHeader>
  );
}

function WhalePositionsSkeleton() {
  return (
    <Table aria-hidden="true" className="table-cull">
      <TableColumnHeaders />
      <TableBody>
        {SKELETON_ROW_KEYS.map((rowKey) => (
          <TableRow key={rowKey} className="h-12 hover:bg-transparent">
            {COLUMNS.map((column) => (
              <TableCell key={column.id} className={cn(CELL_CLASS, ROLE_CLASS[column.role])}>
                <Skeleton className={cn("h-[1.35em] type-data", column.bar)} />
                {column.lines === 2 && <Skeleton className="mt-1 h-[1.2em] w-1/2 type-label" />}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

const WhalePositionRow = memo(function WhalePositionRow({
  position,
  index,
  onSelectWallet,
  onOpenCoin,
}: WhalePositionRowProps) {
  const walletPath = `/whales/${position.userAddress}`;
  return (
    <TableRow
      tabIndex={0}
      aria-label={`Open ${position.coin} position for ${position.userAddress}`}
      onMouseEnter={() => {
        preloadRoute(walletPath);
      }}
      onFocus={() => {
        preloadRoute(walletPath);
      }}
      onClick={() => {
        onSelectWallet(position.userAddress);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onSelectWallet(position.userAddress);
      }}
      className="h-12 cursor-pointer focus-delegated after:pointer-events-none after:absolute after:inset-0 focus-visible:after:shadow-[inset_0_0_0_var(--focus-width)_var(--focus-color)]"
    >
      <TableCell className={cn(CELL_CLASS, "col-num text-muted-foreground")}>{index + 1}</TableCell>
      <TableCell className={cn(CELL_CLASS, "col-addr font-mono")}>
        <Button
          type="button"
          variant="link"
          onClick={(e) => {
            e.stopPropagation();
            onSelectWallet(position.userAddress);
          }}
          size="auto"
          className="block w-0 min-w-full truncate text-left"
          title={position.userAddress}
        >
          {position.userAddress}
        </Button>
      </TableCell>
      <TableCell className={cn(CELL_CLASS, "col-text font-medium")}>
        <Button
          type="button"
          variant="link"
          onClick={(e) => {
            e.stopPropagation();
            onOpenCoin(position.coin);
          }}
          size="auto"
        >
          {position.coin}
        </Button>
      </TableCell>
      <TableCell className={cn(CELL_CLASS, "col-text")}>
        <span className={position.side === "buy" ? "text-gain" : "text-loss"}>
          {position.side === "buy" ? "Long" : "Short"}
        </span>
      </TableCell>
      <TableCell className={cn(CELL_CLASS, "col-num")}>
        <div className="font-medium">{formatCompactUsd(position.notionalUsd)}</div>
        <div className="type-label text-muted-foreground">
          {formatSize(position.size)} {position.coin}
        </div>
      </TableCell>
      <TableCell className={cn(CELL_CLASS, "col-num", toneClass(position.unrealizedPnl))}>
        <div className="font-medium">{formatSignedUsd(position.unrealizedPnl)}</div>
        <div className="type-label">{formatSignedPercent(position.unrealizedPnlPct)}</div>
      </TableCell>
      <TableCell className={cn(CELL_CLASS, "col-num")}>
        {formatPrice(Number(position.entryPx))}
      </TableCell>
      <TableCell className={cn(CELL_CLASS, "col-num")}>
        {position.liquidationPx === undefined || position.liquidationPx === ""
          ? "—"
          : formatPrice(Number(position.liquidationPx))}
      </TableCell>
      <TableCell className={cn(CELL_CLASS, "col-num")}>
        {position.marginUsd == null ? "—" : formatCompactUsd(position.marginUsd)}
      </TableCell>
      <TableCell className={cn(CELL_CLASS, "col-text")}>
        {position.leverageType === "isolated"
          ? "Isolated"
          : position.leverageType === "cross"
            ? "Cross"
            : "—"}
      </TableCell>
      <TableCell className={cn(CELL_CLASS, "col-num")}>
        {position.fundingFee == null ? (
          "—"
        ) : (
          <span className={toneClass(position.fundingFee)}>
            {formatSignedUsd(position.fundingFee)}
          </span>
        )}
      </TableCell>
      <TableCell className={cn(CELL_CLASS, "col-num")}>
        {position.markPrice === undefined || position.markPrice === ""
          ? "—"
          : formatPrice(Number(position.markPrice))}
      </TableCell>
      <TableCell className={cn(CELL_CLASS, "col-text text-muted-foreground")}>
        {formatEntryTime(position.entryTime)}
      </TableCell>
    </TableRow>
  );
}, areWhaleRowPropsEqual);

export function WhalePositionsTable({ onSelectWallet }: WhalePositionsTableProps): JSX.Element {
  const table = useWhalePositionsTable();
  const sentinelRef = useWhalePositionsSentinel(
    table.state.status === "ready",
    table.hasNextPage,
    table.isFetchingNextPage,
    table.fetchNextPage,
  );
  const openCoin = useOpenCoin();

  const empty = table.hasActiveFilters
    ? {
        title: "No matching positions",
        description: "No positions match the current filters.",
        action: (
          <Button variant="outline" onClick={table.clearFilters}>
            Clear filters
          </Button>
        ),
      }
    : {
        title: "No whale positions",
        description: "Positions will appear here once whale activity is detected.",
      };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <WhalePositionFiltersBar
        filters={table.filters}
        onChange={table.onFiltersChange}
        symbolInput={table.symbolInput}
        onSymbolChange={table.onSymbolChange}
        onSymbolSubmit={table.onSymbolSubmit}
        knownSymbols={table.knownSymbols}
        symbolUnknown={table.symbolUnknown}
      />

      <Region
        state={table.state}
        label="Whale positions"
        className="mt-4 flex min-h-0 flex-1 flex-col"
        skeleton={<WhalePositionsSkeleton />}
        empty={empty}
        error={{
          title: "Unable to load whale positions",
          retry: table.retry,
        }}
      >
        {() => (
          <Table
            aria-label="Whale positions"
            className="table-cull"
            footer={<div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />}
          >
            <TableColumnHeaders />
            <TableBody>
              {table.rows.map((position, index) => (
                <WhalePositionRow
                  key={whalePositionRowKey(position)}
                  position={position}
                  index={index}
                  onSelectWallet={onSelectWallet}
                  onOpenCoin={openCoin}
                />
              ))}
            </TableBody>
          </Table>
        )}
      </Region>

      <span aria-live="polite" className="sr-only">
        {table.isFetchingNextPage
          ? "Loading more…"
          : table.state.status === "ready" && !table.hasNextPage
            ? "All positions loaded"
            : ""}
      </span>
    </div>
  );
}
