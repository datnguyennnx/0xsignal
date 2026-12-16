import { ChevronDown } from "lucide-react";
import { cn } from "cn";

import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { useLightRef } from "@/lib/light/use-light-ref";

interface MarketSelectorButtonProps {
  readonly label: string;
  readonly onOpen: () => void;
}

const SELECTOR_SURFACE = surfaceAttrs({ role: "control" });

export const CAPSULE_CLASS =
  "relative box-border inline-flex h-[36px] shrink-0 items-center rounded-full px-2 [--ctl-h:36px]";

export function MarketSelectorButton({ label, onOpen }: MarketSelectorButtonProps) {
  const lightRef = useLightRef();

  return (
    <button
      type="button"
      {...SELECTOR_SURFACE}
      ref={lightRef}
      aria-label="Select market"
      onClick={onOpen}
      data-market-selector="solid"
      data-shape="capsule"
      className={cn(
        CAPSULE_CLASS,
        "min-w-0 gap-1 text-left",
        "hit-area focus-ring press motion-control [--press-scale:0.96]",
      )}
    >
      <span className="min-w-0 truncate type-control font-semibold">{label}</span>
      <ChevronDown className="size-icon-sm shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
  );
}
