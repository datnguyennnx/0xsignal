import { memo } from "react";
import { cn } from "cn";
import { TableRow, TableCell } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import type { AsyncStatus } from "@/lib/async-state";

export interface TableLoadingColumn {
  readonly key: string;
  /** Cell class matching the body cell for this column. */
  readonly className?: string | undefined;
  /** Skeleton bar width class matching the column content. */
  readonly width?: string | undefined;
  /** Two-line cells get a secondary bar under the primary one. */
  readonly lines?: 1 | 2 | undefined;
}

interface TableEmptyRowProps {
  colSpan: number;
  /** The table query's status; a "ready" table renders its own rows instead. */
  status: AsyncStatus;
  /** Only rendered for the error state. */
  onRetry?: (() => void) | undefined;
  /** Skeleton row count while loading. */
  rows?: number;
  /** Per-column descriptors for loading rows; omitted falls back to equal bars. */
  loadingColumns?: readonly TableLoadingColumn[] | undefined;
  /** Alias for `loadingColumns`. */
  columns?: readonly TableLoadingColumn[] | undefined;
  /** Loading row height class; defaults to the real table row token. */
  loadingRowClassName?: string | undefined;
  /** Names the object and the next step; there is no generic fallback. */
  emptyTitle: string;
  emptyDescription?: string;
  errorTitle?: string;
  errorDescription?: string;
}

const LOADING_ROW_CLASS = "hover:bg-transparent";
const DEFAULT_LOADING_ROW_HEIGHT_CLASS = "h-(--row-table)";
const LOADING_BAR_CLASS = "h-[1.35em] type-data";

function LoadingStatus() {
  return (
    <output aria-live="polite" aria-busy="true" className="sr-only">
      Loading data
    </output>
  );
}

function ColumnLoadingRows({
  rows,
  loadingColumns,
  rowHeightClass,
}: {
  rows: number;
  loadingColumns: readonly TableLoadingColumn[];
  rowHeightClass: string;
}) {
  return (
    <>
      {Array.from({ length: rows }, (_, rowIndex) => (
        <TableRow key={rowIndex} className={cn(LOADING_ROW_CLASS, rowHeightClass)}>
          {loadingColumns.map((column, columnIndex) => (
            <TableCell key={column.key} className={column.className}>
              {rowIndex === 0 && columnIndex === 0 ? <LoadingStatus /> : null}
              <Skeleton className={cn(LOADING_BAR_CLASS, column.width ?? "w-3/4")} />
              {column.lines === 2 ? <Skeleton className="mt-1 h-[1.2em] w-1/2 type-label" /> : null}
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

function FallbackLoadingRows({
  rows,
  colSpan,
  rowHeightClass,
}: {
  rows: number;
  colSpan: number;
  rowHeightClass: string;
}) {
  return (
    <>
      {Array.from({ length: rows }, (_row, rowIndex) => (
        <TableRow key={rowIndex} className={cn(LOADING_ROW_CLASS, rowHeightClass)}>
          <TableCell colSpan={colSpan} className="p-0">
            {rowIndex === 0 ? <LoadingStatus /> : null}
            <div className="flex items-center gap-4 px-2" aria-hidden="true">
              {Array.from({ length: colSpan }, (_, columnIndex) => (
                <Skeleton key={columnIndex} className="h-[1.5em] flex-1" />
              ))}
            </div>
          </TableCell>
        </TableRow>
      ))}
    </>
  );
}

function TableLoadingRows({
  rows,
  colSpan,
  loadingColumns,
  rowHeightClass,
}: {
  rows: number;
  colSpan: number;
  loadingColumns: readonly TableLoadingColumn[] | undefined;
  rowHeightClass: string;
}) {
  if (loadingColumns !== undefined && loadingColumns.length > 0) {
    return (
      <ColumnLoadingRows
        rows={rows}
        loadingColumns={loadingColumns}
        rowHeightClass={rowHeightClass}
      />
    );
  }
  return <FallbackLoadingRows rows={rows} colSpan={colSpan} rowHeightClass={rowHeightClass} />;
}

export const TableEmptyRow = memo(function TableEmptyRow({
  colSpan,
  status,
  onRetry,
  rows = 3,
  loadingColumns,
  columns,
  loadingRowClassName = DEFAULT_LOADING_ROW_HEIGHT_CLASS,
  emptyTitle,
  emptyDescription,
  errorTitle,
  errorDescription,
}: TableEmptyRowProps) {
  if (status === "loading") {
    return (
      <TableLoadingRows
        rows={rows}
        colSpan={colSpan}
        loadingColumns={loadingColumns ?? columns}
        rowHeightClass={loadingRowClassName}
      />
    );
  }

  if (status === "error") {
    return (
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={colSpan} className="p-0">
          <div role="alert">
            <ErrorState
              {...(errorTitle === undefined ? {} : { title: errorTitle })}
              {...(errorDescription === undefined ? {} : { description: errorDescription })}
              retryAction={onRetry}
              size="sm"
              className="py-6"
            />
          </div>
        </TableCell>
      </TableRow>
    );
  }

  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colSpan} className="py-6">
        <EmptyState
          title={emptyTitle}
          {...(emptyDescription === undefined ? {} : { description: emptyDescription })}
        />
      </TableCell>
    </TableRow>
  );
});
