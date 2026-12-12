import { useCallback, useState } from "react";
import type { ActiveIndicator, IndicatorConfig } from "@0xsignal/shared";
import { ChevronLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { MobileSheet } from "@/components/ui/sheet";
import { IndicatorConfigPanel } from "@/features/chart/components/config-panel";
import type { IndicatorCategory } from "@/features/chart/components/indicator-modal-category-list";
import { useIndicatorModalData } from "@/features/chart/hooks/use-indicator-modal-data";
import { isIndicatorExplorerHidden } from "@/features/chart/lib/indicator-explorer";

import { IndicatorList } from "./indicator-list";
import { IndicatorSearch } from "./indicator-search";
import { IndicatorSheetEmpty } from "./indicator-sheet-empty";
import { IndicatorTabs } from "./indicator-tabs";

interface IndicatorSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeIndicators: ActiveIndicator[];
  onAddIndicator: (config: IndicatorConfig, params?: Record<string, number>) => void;
  onRemoveIndicator: (indicatorId: string) => void;
}

export function IndicatorSheet({
  open,
  onOpenChange,
  activeIndicators,
  onAddIndicator,
  onRemoveIndicator,
}: IndicatorSheetProps) {
  const [category, setCategory] = useState<IndicatorCategory>("active");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [configuring, setConfiguring] = useState(false);

  const data = useIndicatorModalData({ activeIndicators, category, query, selectedId });
  const selectedIndicator = data.selectedIndicator;
  const trimmedQuery = query.trim();

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next) {
        setQuery("");
        setSelectedId(null);
        setConfiguring(false);
      }
      onOpenChange(next);
    },
    [onOpenChange],
  );

  const selectCategory = (next: IndicatorCategory): void => {
    setCategory(next);
    setQuery("");
    setSelectedId(null);
    setConfiguring(false);
  };

  const toggleIndicator = (indicator: IndicatorConfig): void => {
    if ((data.activeByBaseId.get(indicator.id)?.length ?? 0) > 0) {
      onRemoveIndicator(indicator.id);
      return;
    }
    onAddIndicator(indicator);
  };

  const configureIndicator = (indicatorId: string): void => {
    setSelectedId(indicatorId);
    setConfiguring(true);
  };

  const searchVisible = !isIndicatorExplorerHidden(
    category,
    data.activeIndicatorCount,
    data.normalizedQuery,
  );

  return (
    <MobileSheet
      open={open}
      onOpenChange={handleOpenChange}
      title="Indicators"
      description={`${activeIndicators.length} active`}
      detent="large"
      sheet="indicators"
      className="[--hit-min:2.75rem]"
    >
      {configuring && selectedIndicator !== null ? (
        <div data-indicator-settings className="flex min-w-0 flex-col gap-(--space-2) pb-px">
          <div className="flex items-center">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setConfiguring(false);
              }}
              className="-ms-2 gap-1 px-2 text-muted-foreground hover:text-foreground"
            >
              <ChevronLeft aria-hidden="true" />
              Back to indicators
            </Button>
          </div>
          <IndicatorConfigPanel
            indicator={selectedIndicator}
            activeIndicators={data.selectedActiveIndicators}
            onApply={(params) => {
              onAddIndicator(selectedIndicator, params);
            }}
            onRemoveInstance={onRemoveIndicator}
          />
        </div>
      ) : (
        <div data-indicator-list-view className="flex min-w-0 flex-col gap-(--space-2) pb-px">
          <IndicatorTabs
            category={category}
            counts={data.categoryCounts}
            onSelect={selectCategory}
          />

          {searchVisible ? (
            <IndicatorSearch id={data.searchId} value={query} onChange={setQuery} />
          ) : null}

          {data.indicators.length === 0 ? (
            <IndicatorSheetEmpty
              category={category}
              trimmedQuery={trimmedQuery}
              onShowAll={() => {
                setQuery("");
              }}
              onBrowse={() => {
                selectCategory("overlays");
              }}
            />
          ) : (
            <IndicatorList
              indicators={data.indicators}
              activeByBaseId={data.activeByBaseId}
              selectedId={selectedId}
              onConfigure={configureIndicator}
              onToggle={toggleIndicator}
            />
          )}
        </div>
      )}
    </MobileSheet>
  );
}
