import { useState, type UIEvent } from "react";
import { Search, X } from "lucide-react";
import type { ActiveIndicator, IndicatorConfig } from "@0xsignal/shared";
import { cn } from "cn";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { IndicatorCategory } from "./indicator-modal-category-list";
import { isIndicatorExplorerHidden } from "../lib/indicator-explorer";

const EXPLORER_WINDOW_SIZE = 16;
const EXPLORER_SCROLL_THRESHOLD = 32;

interface IndicatorModalExplorerProps {
  category: IndicatorCategory;
  activeIndicatorCount: number;
  searchId: string;
  query: string;
  normalizedQuery: string;
  indicators: IndicatorConfig[];
  selectedIndicator: IndicatorConfig | null;
  activeByBaseId: Map<string, ActiveIndicator[]>;
  onQueryChange: (query: string) => void;
  onSelectIndicator: (indicatorId: string) => void;
}

export function IndicatorModalExplorer({
  category,
  activeIndicatorCount,
  searchId,
  query,
  normalizedQuery,
  indicators,
  selectedIndicator,
  activeByBaseId,
  onQueryChange,
  onSelectIndicator,
}: IndicatorModalExplorerProps) {
  const searchVisible = !isIndicatorExplorerHidden(category, activeIndicatorCount, normalizedQuery);

  // A searchless, listless column would read as a blank strip.
  if (!searchVisible && indicators.length === 0) return null;

  return (
    <div data-indicator-explorer className="flex min-h-0 min-w-0 flex-col">
      {searchVisible && (
        <div className="p-panel">
          <div className="relative">
            <Search
              className="absolute top-1/2 left-3 size-icon -translate-y-1/2 text-muted-foreground pointer-events-none"
              aria-hidden="true"
            />

            <label htmlFor={searchId} className="sr-only">
              Search indicators
            </label>

            <Input
              id={searchId}
              value={query}
              onChange={(event) => {
                onQueryChange(event.target.value);
              }}
              placeholder="Find indicator..."
              className="rounded-control border-border bg-secondary pl-9 pr-8 text-secondary-foreground focus-ring"
            />

            {query && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => {
                  onQueryChange("");
                }}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground transition-colors hover:bg-transparent hover:text-foreground dark:hover:bg-transparent"
              >
                <X className="size-icon" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      )}

      {indicators.length > 0 && (
        <IndicatorModalExplorerList
          key={`${category}:${normalizedQuery}`}
          indicators={indicators}
          selectedIndicator={selectedIndicator}
          activeByBaseId={activeByBaseId}
          onSelectIndicator={onSelectIndicator}
        />
      )}
    </div>
  );
}

interface IndicatorModalExplorerListProps {
  indicators: IndicatorConfig[];
  selectedIndicator: IndicatorConfig | null;
  activeByBaseId: Map<string, ActiveIndicator[]>;
  onSelectIndicator: (indicatorId: string) => void;
}

function IndicatorModalExplorerList({
  indicators,
  selectedIndicator,
  activeByBaseId,
  onSelectIndicator,
}: IndicatorModalExplorerListProps) {
  const [visibleCount, setVisibleCount] = useState(EXPLORER_WINDOW_SIZE);
  const visibleIndicators = indicators.slice(0, visibleCount);
  const hasHidden = visibleIndicators.length < indicators.length;

  const handleScroll = (event: UIEvent<HTMLDivElement>): void => {
    if (!hasHidden) return;
    const node = event.currentTarget;
    if (node.scrollTop + node.clientHeight < node.scrollHeight - EXPLORER_SCROLL_THRESHOLD) return;
    setVisibleCount((count) => Math.min(indicators.length, count + EXPLORER_WINDOW_SIZE));
  };

  return (
    <div
      data-indicator-explorer-list
      onScroll={handleScroll}
      className="flex-1 overflow-y-auto px-3 py-2 min-h-0 scrollbar-none overscroll-none"
    >
      <div className="flex flex-col gap-1">
        {visibleIndicators.map((indicator) => {
          const activeCount = activeByBaseId.get(indicator.id)?.length ?? 0;
          const isSelected = selectedIndicator?.id === indicator.id;

          return (
            <button
              key={indicator.id}
              type="button"
              data-indicator-row
              onClick={() => {
                onSelectIndicator(indicator.id);
              }}
              className={cn(
                "w-full flex items-center gap-(--control-gap) rounded-control px-3 py-2 type-control transition-[background-color,color,box-shadow] focus-ring",
                isSelected
                  ? "bg-(--selected-fill) text-foreground font-semibold"
                  : "font-medium text-muted-foreground transition-[background-color,color] duration-(--dur-fast) hover:bg-(--control-hover-bg) hover:text-foreground",
              )}
            >
              <div
                className={cn(
                  "w-1.5 h-1.5 rounded-full shrink-0 transition-[background-color,box-shadow]",
                  activeCount > 0 ? "bg-foreground" : "bg-muted-foreground/25",
                  isSelected && "shadow-(--selected-shadow)",
                )}
              />
              <span className="flex-1 text-left truncate">{indicator.name}</span>
              {activeCount > 0 ? (
                <span className="type-data font-bold text-muted-foreground px-1">
                  {activeCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
