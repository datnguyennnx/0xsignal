import { cn } from "cn";

import type { IndicatorCategory } from "@/features/chart/components/indicator-modal-category-list";

const TABS: readonly { id: IndicatorCategory; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "overlays", label: "Overlays" },
  { id: "oscillators", label: "Oscillators" },
];

interface IndicatorTabsProps {
  category: IndicatorCategory;
  counts: Record<IndicatorCategory, number>;
  onSelect: (category: IndicatorCategory) => void;
}

export function IndicatorTabs({ category, counts, onSelect }: IndicatorTabsProps) {
  return (
    <fieldset
      data-indicator-tabs
      aria-label="Indicator categories"
      className="grid shrink-0 grid-cols-3 gap-0.5 rounded-control bg-secondary p-0.5"
    >
      {TABS.map((tab) => {
        const active = tab.id === category;
        return (
          <button
            key={tab.id}
            type="button"
            aria-pressed={active}
            onClick={() => {
              onSelect(tab.id);
            }}
            className={cn(
              "hit-area motion-control press flex h-(--control-h) min-w-0 items-center justify-center gap-1 rounded-[calc(var(--radius-control)-0.125rem)] px-1 type-control font-medium transition-colors duration-(--dur-fast) focus-ring",
              active
                ? "bg-(--control-active-bg) text-foreground shadow-(--selected-shadow)"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span className="truncate">{tab.label}</span>
            <span
              className={cn(
                "shrink-0 rounded-chip px-1 type-data font-bold tabular-nums",
                active ? "bg-foreground/10 text-foreground" : "text-muted-foreground/80",
              )}
            >
              {counts[tab.id]}
            </span>
          </button>
        );
      })}
    </fieldset>
  );
}
