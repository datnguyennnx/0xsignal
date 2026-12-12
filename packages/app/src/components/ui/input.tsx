import * as React from "react";
import { cn } from "cn";
import { useLightRef } from "@/lib/light/use-light-ref";

import { surfaceAttrs } from "@/components/surface/surface-attrs";

function Input({
  className,
  type,
  bare = false,
  ...props
}: Omit<React.ComponentProps<"input">, "size"> & { bare?: boolean }) {
  const lightRef = useLightRef();
  return (
    <span data-slot="input-frame" className="hit-frame hit-frame-fill">
      <input
        type={type}
        data-slot="input"
        data-shape="rect"
        {...(bare ? {} : surfaceAttrs({ role: "well" }))}
        ref={lightRef}
        className={cn(
          "motion-control h-control w-full min-w-0 px-(--control-px) type-control selection:bg-(--control-active-bg) selection:text-foreground file:inline-flex file:h-full file:border-0 file:bg-transparent file:type-control file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-(--state-disabled-opacity)",
          "invalid-ring",
          className,
        )}
        {...props}
      />
    </span>
  );
}

export { Input };
