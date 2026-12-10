import { useMemo, type ReactNode } from "react";
import type { ClearinghouseState } from "@0xsignal/shared";

import { useOpenCoin } from "@/components/app-side-panel-context";
import { Region } from "@/components/region";
import { Surface } from "@/components/surface/surface";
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
import { toAsyncState } from "@/lib/async-state";
import { toneClass } from "@/lib/state-classes";
import { derivePositionDisplay, type PositionDisplay } from "@/features/trade/lib/position-display";

import { useWhaleClearinghouseState } from "../hooks/use-portfolio-data";

const SURFACE = "h-full min-h-0 flex flex-col p-panel gap-stack";
const CELL = "px-2 py-1";
const CELL_NUM = "px-2 py-1 text-right tabular-nums";

const SKELETON_ROW_KEYS = Array.from({ length: 3 }, (_, index) => `position-row-${index}`);

type Position = ClearinghouseState["assetPositions"][number]["position"];

const POSITION_DISPLAY_CONTEXT = {
  markPrice: { kind: "none" },
  liquidation: "non-zero",
} as const;

interface PositionCellInput {
  position: Position;
  display: PositionDisplay;
  onOpenCoin: (coin: string) => void;
}

interface PositionColumn {
  label: string;
  /** Right-aligned tabular cells; the header and the skeleton read the same flag. */
  numeric: boolean;
  cell: (input: PositionCellInput) => ReactNode;
}

/** One ordered descriptor drives the header, the skeleton and the body, so the eight columns cannot drift. */
const POSITION_COLUMNS: readonly PositionColumn[] = [
  {
    label: "Asset",
    numeric: false,
    cell: ({ position, onOpenCoin }) => (
      <button
        type="button"
        onClick={() => {
          onOpenCoin(position.coin);
        }}
        className="font-medium underline-offset-2 hover:underline focus-inset"
      >
        {position.coin}
      </button>
    ),
  },
  {
    label: "Side",
    numeric: false,
    cell: ({ display }) => (
      <span className={display.side === "long" ? "text-gain" : "text-loss"}>
        {display.side === "long" ? "Long" : "Short"}
      </span>
    ),
  },
  {
    label: "Size",
    numeric: true,
    cell: ({ position, display }) => `${formatSize(display.absoluteSize)} ${position.coin}`,
  },
  {
    label: "Notional",
    numeric: true,
    cell: ({ display }) => formatCompactUsd(display.notional),
  },
  {
    label: "PnL",
    numeric: true,
    cell: ({ display }) => (
      <span className={toneClass(display.unrealizedPnl)}>
        {formatSignedUsd(display.unrealizedPnl)} {formatSignedPercent(display.roePercent)}
      </span>
    ),
  },
  {
    label: "Entry",
    numeric: true,
    cell: ({ display }) => formatPrice(display.entryPrice),
  },
  {
    label: "Liq.",
    numeric: true,
    cell: ({ display }) =>
      display.liquidationPrice === null ? "—" : formatPrice(display.liquidationPrice),
  },
  {
    label: "Leverage",
    numeric: false,
    cell: ({ position }) => (
      <span className="text-muted-foreground">
        {position.leverage.type === "isolated"
          ? `Isolated ${position.leverage.value}x`
          : `Cross ${position.leverage.value}x`}
      </span>
    ),
  },
];

function columnClass(column: PositionColumn): string {
  return column.numeric ? CELL_NUM : CELL;
}

function PositionRow({
  position,
  onOpenCoin,
}: {
  position: Position;
  onOpenCoin: (coin: string) => void;
}) {
  const display = derivePositionDisplay(position, POSITION_DISPLAY_CONTEXT);
  return (
    <TableRow>
      {POSITION_COLUMNS.map((column) => (
        <TableCell key={column.label} className={columnClass(column)}>
          {column.cell({ position, display, onOpenCoin })}
        </TableCell>
      ))}
    </TableRow>
  );
}

function PositionsSkeleton() {
  return (
    <>
      <Skeleton className="h-5 w-32" />
      <Table aria-hidden="true">
        <TableBody>
          {SKELETON_ROW_KEYS.map((rowKey) => (
            <TableRow key={rowKey} className="hover:bg-transparent">
              {POSITION_COLUMNS.map((column) => (
                <TableCell key={column.label} className={columnClass(column)}>
                  <Skeleton className="h-[1.2em] w-full" />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}

/** Read-only open positions for one third-party account. */
export function WhaleAccountPositions({ address }: { address: string }) {
  const { data, isLoading, isError, refetch } = useWhaleClearinghouseState(address);
  const openCoin = useOpenCoin();

  const positions = useMemo(
    () =>
      data?.assetPositions.map((entry) => entry.position).filter((p) => Number(p.szi) !== 0) ?? [],
    [data],
  );

  const state = toAsyncState({
    isPending: isLoading,
    isError,
    data,
    isEmpty: () => positions.length === 0,
  });

  return (
    <Surface surfaceRole="card" radius="panel" className={`${SURFACE} overflow-hidden`}>
      <Region
        state={state}
        label="Whale open positions"
        className="flex min-h-0 flex-1 flex-col gap-stack"
        skeleton={<PositionsSkeleton />}
        empty={{
          title: "No open positions",
          description: "This account has no open perps positions.",
        }}
        error={{
          title: "Unable to load positions",
          description: "This account's open positions could not be loaded.",
          retry: () => {
            void refetch();
          },
        }}
      >
        {() => (
          <>
            <h2 className="px-4 pt-4 pb-2 type-title font-semibold">Open Positions</h2>
            <Table aria-label="Whale open positions">
              <TableHeader>
                <TableRow>
                  {POSITION_COLUMNS.map((column) => (
                    <TableHead key={column.label} className={columnClass(column)}>
                      {column.label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {positions.map((position) => (
                  <PositionRow key={position.coin} position={position} onOpenCoin={openCoin} />
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </Region>
    </Surface>
  );
}
