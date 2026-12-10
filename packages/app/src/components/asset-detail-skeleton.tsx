import { Skeleton } from "@/components/ui/skeleton";
import { cellWidth, GRID_GUTTER_FRACTION } from "@/core/grid/collision";
import { GRID_GUTTER_CSS, INITIAL_LAYOUT } from "@/core/grid/constants";

function initialSpan(id: string, dimension: "w" | "h"): number {
  return INITIAL_LAYOUT.find((panel) => panel.i === id)?.[dimension] ?? 0;
}

/** Panel width as the percentage the live dashboard places it at (see ResizableWrapper). */
const panelWidth = (columns: number): string =>
  `${((columns * cellWidth() + (columns - 1) * GRID_GUTTER_FRACTION) * 100).toFixed(2)}%`;
const WIDE_COLUMNS = ["chart", "orderbook", "orderform"]
  .map((id) => panelWidth(initialSpan(id, "w")))
  .join(" ");
const WIDE_COLUMN_GAP = `${(GRID_GUTTER_FRACTION * 100).toFixed(2)}%`;
const CHART_STACK_ROWS = `${initialSpan("chart", "h")}fr ${initialSpan("positions", "h")}fr`;

export function AssetDetailSkeleton() {
  return (
    <div className="container-fluid flex flex-col min-h-(--trading-region-height) select-none animate-in fade-in duration-(--dur-base) ease-premium">
      <header className="shrink-0 flex flex-col min-h-[calc(2.25rem_+_1.625*0.6875rem_+_clamp(0.25rem,0.5vw,0.375rem))] pb-1">
        <div className="flex h-9 items-center gap-2">
          <Skeleton className="size-5 shrink-0 rounded-full" />
          <Skeleton className="h-5 w-40" />
        </div>
      </header>
      <div className="container-query flex-1 min-h-0 flex flex-col">
        <div
          className="hidden @[80rem]:grid flex-1 min-h-0 grid-rows-[minmax(0,1fr)]"
          style={{ gridTemplateColumns: WIDE_COLUMNS, columnGap: WIDE_COLUMN_GAP }}
        >
          <div
            className="min-h-0 grid"
            style={{ gridTemplateRows: CHART_STACK_ROWS, rowGap: GRID_GUTTER_CSS }}
          >
            <Skeleton className="min-h-0 rounded-panel" />
            <Skeleton className="min-h-0 rounded-panel" />
          </div>
          <Skeleton className="min-h-0 rounded-panel" />
          <Skeleton className="min-h-0 rounded-panel" />
        </div>
        <div className="grid @[80rem]:hidden flex-1 min-h-0 grid-cols-[7fr_3fr] grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-1">
          <Skeleton className="min-h-0 rounded-panel" />
          <Skeleton className="min-h-0 rounded-panel" />
          <Skeleton className="min-h-0 rounded-panel" />
          <Skeleton className="min-h-0 rounded-panel" />
        </div>
      </div>
    </div>
  );
}
