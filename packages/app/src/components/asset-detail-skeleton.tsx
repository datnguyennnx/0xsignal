import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { cellWidth, GRID_GUTTER_FRACTION } from "@/core/grid/collision";
import { GRID_GUTTER_CSS, INITIAL_LAYOUT } from "@/core/grid/constants";
import { useFormFactor } from "@/lib/form-factor";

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

const METRIC_COUNT = 6;

function AssetHeaderSkeleton() {
  return (
    <header className="container-query shrink-0">
      <div className="flex w-full min-w-0 flex-wrap items-center gap-x-2">
        <div className="flex h-(--control-h) min-w-24 items-center gap-2">
          <Skeleton className="size-[calc(var(--text-title-lg)*1.2)] shrink-0 rounded-full" />
          <SkeletonText className="w-28 text-[length:var(--text-title-lg)] leading-(--line-height-title-lg)" />
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          {Array.from({ length: METRIC_COUNT }, (_, index) => (
            <div key={index} className="flex flex-col">
              <SkeletonText className="mb-1 w-16 type-label" />
              <SkeletonText className="w-20 type-data" />
            </div>
          ))}
        </div>
        <div className="flex basis-full justify-end @[80rem]:ml-6 @[80rem]:min-w-[clamp(18rem,20vw,26rem)] @[80rem]:grow @[80rem]:basis-[clamp(18rem,20vw,26rem)]">
          <SkeletonText className="w-2/3 type-label @[80rem]:w-full" />
        </div>
      </div>
    </header>
  );
}

function MobileAssetDetailSkeleton() {
  return (
    <div
      data-skeleton-layout="mobile"
      className="flex min-h-0 min-w-0 w-full flex-1 flex-col gap-2 overflow-y-auto overscroll-contain"
    >
      <header className="flex h-14 min-w-0 shrink-0 items-center gap-(--control-gap)">
        <Skeleton surface="flat" className="h-(--control-h) w-32 rounded-control" />
        <Skeleton surface="flat" className="ms-auto size-(--control-h) rounded-full" />
      </header>
      <Skeleton surface="flat" className="h-[40dvh] w-full shrink-0 rounded-panel" />
      <Skeleton surface="flat" className="h-40 w-full shrink-0 rounded-control" />
      <Skeleton surface="flat" className="h-48 w-full shrink-0 rounded-panel" />
    </div>
  );
}

export function AssetDetailSkeleton() {
  const formFactor = useFormFactor();

  if (formFactor !== "expanded") {
    return (
      <div className="container-fluid flex min-h-0 flex-1 flex-col select-none animate-in fade-in duration-(--dur-base) ease-premium">
        <MobileAssetDetailSkeleton />
      </div>
    );
  }

  return (
    <div className="container-fluid flex flex-col min-h-(--trading-region-height) select-none animate-in fade-in duration-(--dur-base) ease-premium">
      <AssetHeaderSkeleton />
      <div className="container-query flex-1 min-h-0 flex flex-col">
        <div
          data-skeleton-layout="wide"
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
        <div
          data-skeleton-layout="split"
          className="hidden @[64rem]:grid @[80rem]:hidden flex-1 min-h-0 grid-cols-[7fr_3fr] grid-rows-[minmax(0,3fr)_minmax(0,1fr)] gap-2"
        >
          <Skeleton className="min-h-0 rounded-panel" />
          <Skeleton className="min-h-0 rounded-panel" />
          <Skeleton className="min-h-0 rounded-panel" />
          <Skeleton className="min-h-0 rounded-panel" />
        </div>
        <div
          data-skeleton-layout="compact"
          className="flex @[64rem]:hidden flex-1 min-h-0 flex-col gap-2 overflow-hidden"
        >
          <Skeleton className="h-control w-full shrink-0 rounded-full" />
          <Skeleton className="h-[clamp(18rem,52dvh,30rem)] w-full shrink-0 rounded-panel" />
          <Skeleton className="h-48 w-full shrink-0 rounded-panel" />
          <Skeleton className="min-h-32 w-full rounded-panel" />
        </div>
      </div>
    </div>
  );
}
