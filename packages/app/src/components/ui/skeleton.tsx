import { cn } from "cn";

import { surfaceAttrs } from "@/components/surface/surface-attrs";

const WELL_SURFACE = surfaceAttrs({ role: "well" });
const FLAT_SURFACE = "rounded-(--r-rect) bg-(--surface-recessed)";

type SkeletonSurface = "well" | "flat";

interface SkeletonProps extends React.ComponentProps<"div"> {
  readonly surface?: SkeletonSurface;
}

function Skeleton({ className, surface = "well", ...props }: SkeletonProps) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      {...(surface === "flat" ? {} : WELL_SURFACE)}
      className={cn("content-fade state-delay", surface === "flat" && FLAT_SURFACE, className)}
      {...props}
    />
  );
}

interface SkeletonTextProps extends SkeletonProps {}

/** One text line, sized to the inherited type role's line box. */
function SkeletonText({ className, surface = "well", ...props }: SkeletonTextProps) {
  return (
    <Skeleton
      surface={surface}
      className={cn("inline-block h-[1lh] w-full rounded-control align-middle", className)}
      {...props}
    />
  );
}

export { Skeleton, SkeletonText };
