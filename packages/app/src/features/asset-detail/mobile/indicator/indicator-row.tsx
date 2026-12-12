import type { IndicatorConfig } from "@0xsignal/shared";
import { ChevronRight, Minus, Plus } from "lucide-react";
import { cn } from "cn";

interface IndicatorRowProps {
  indicator: IndicatorConfig;
  activeCount: number;
  selected: boolean;
  onConfigure: (indicatorId: string) => void;
  onToggle: (indicator: IndicatorConfig) => void;
}

export function IndicatorRow({
  indicator,
  activeCount,
  selected,
  onConfigure,
  onToggle,
}: IndicatorRowProps) {
  const active = activeCount > 0;

  return (
    <li data-indicator-row data-active={active ? "" : undefined}>
      <div
        className={cn(
          "flex items-stretch gap-0.5 rounded-control transition-colors duration-(--dur-fast)",
          selected ? "bg-(--selected-fill)" : "hover:bg-(--control-hover-bg)",
        )}
      >
        <button
          type="button"
          data-selected={selected ? "" : undefined}
          onClick={() => {
            onConfigure(indicator.id);
          }}
          className="press flex min-h-[3rem] min-w-0 flex-1 items-center gap-2 rounded-control px-2 py-1 text-left focus-ring"
        >
          <span
            aria-hidden="true"
            className={cn(
              "size-1.5 shrink-0 rounded-full transition-colors",
              active ? "bg-foreground" : "bg-muted-foreground/30",
            )}
          />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate type-control font-medium text-foreground">
              {indicator.name}
            </span>
            <span className="truncate type-label text-muted-foreground">
              {indicator.description}
            </span>
          </span>
          {active ? (
            <span
              aria-hidden="true"
              className="shrink-0 rounded-chip bg-muted px-1 type-data font-bold text-muted-foreground tabular-nums"
            >
              {activeCount}
            </span>
          ) : null}
          <ChevronRight
            aria-hidden="true"
            className="size-icon-sm shrink-0 text-muted-foreground/60"
          />
        </button>

        <button
          type="button"
          aria-label={active ? `Remove ${indicator.name}` : `Add ${indicator.name}`}
          onClick={() => {
            onToggle(indicator);
          }}
          className={cn(
            "hit-area press motion-control my-auto me-1 inline-flex size-(--icon-btn) shrink-0 items-center justify-center rounded-full transition-colors duration-(--dur-fast) focus-ring",
            active
              ? "bg-(--control-active-bg) text-foreground"
              : "text-muted-foreground hover:bg-(--control-hover-bg) hover:text-foreground",
          )}
        >
          {active ? (
            <Minus className="size-icon" aria-hidden="true" />
          ) : (
            <Plus className="size-icon" aria-hidden="true" />
          )}
        </button>
      </div>
    </li>
  );
}
