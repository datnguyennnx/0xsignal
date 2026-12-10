import { cn } from "cn";

import { surfaceAttrs } from "@/components/surface/surface-attrs";

const WELL_SURFACE = surfaceAttrs({ role: "well" });

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      {...WELL_SURFACE}
      className={cn("content-fade state-delay", className)}
      {...props}
    />
  );
}

export { Skeleton };
