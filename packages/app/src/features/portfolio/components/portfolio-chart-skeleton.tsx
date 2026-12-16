import { Skeleton } from "@/components/ui/skeleton";

export const CHART_FRAME =
  "flex flex-1 items-center justify-center min-h-(--panel-state-min-h) max-lg:h-(--panel-state-min-h) max-lg:flex-none";

const CHART_MIN_HEIGHT = "min-h-(--panel-state-min-h)";

export function ChartSkeleton() {
  return (
    <>
      <div aria-hidden="true" className="flex flex-wrap items-center gap-inline">
        <div className="inline-flex h-control items-center gap-1 rounded-full p-1">
          {[0, 1, 2].map((cell) => (
            <Skeleton key={cell} className="h-full w-16 rounded-full" />
          ))}
        </div>
        <Skeleton className="ms-auto h-control w-20 rounded-control" />
      </div>
      <div aria-hidden="true" className={CHART_FRAME}>
        <Skeleton className={`h-full w-full ${CHART_MIN_HEIGHT}`} />
      </div>
    </>
  );
}
