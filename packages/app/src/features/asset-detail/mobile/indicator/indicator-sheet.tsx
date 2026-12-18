import { useCallback, useState } from "react";
import type { ActiveIndicator, IndicatorConfig } from "@0xsignal/shared";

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

interface IndicatorSheetBodyProps extends Omit<IndicatorSheetProps, "open"> {
  category: IndicatorCategory;
  onCategoryChange: (category: IndicatorCategory) => void;
}

export function IndicatorSheet({ open, ...props }: IndicatorSheetProps) {
  const [category, setCategory] = useState<IndicatorCategory>("active");
  if (!open) return null;
  return <IndicatorSheetBody {...props} category={category} onCategoryChange={setCategory} />;
}

function IndicatorSheetBody({
  onOpenChange,
  activeIndicators,
  onAddIndicator,
  onRemoveIndicator,
  category,
  onCategoryChange,
}: IndicatorSheetBodyProps) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [configuring, setConfiguring] = useState(false);

  const data = useIndicatorModalData({ activeIndicators, category, query, selectedId });
  const selectedIndicator = data.selectedIndicator;
  const trimmedQuery = query.trim();
  const isSettings = configuring && selectedIndicator !== null;

  const selectCategory = (next: IndicatorCategory): void => {
    onCategoryChange(next);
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

  const backToIndicators = useCallback((): void => {
    setConfiguring(false);
  }, []);

  const searchVisible = !isIndicatorExplorerHidden(
    category,
    data.activeIndicatorCount,
    data.normalizedQuery,
  );

  return (
    <MobileSheet
      open
      onOpenChange={onOpenChange}
      title={isSettings ? selectedIndicator.name : "Indicators"}
      titleClassName="text-[1.0625rem] leading-tight tracking-(--tracking-title)"
      description={`${activeIndicators.length} active`}
      detent="large"
      sheet="indicators"
      className="h-fit [--hit-min:2.75rem]"
      {...(isSettings ? { onBack: backToIndicators, backLabel: "Back to indicators" } : {})}
    >
      {isSettings ? (
        <div data-indicator-settings className="flex min-w-0 flex-col">
          <IndicatorConfigPanel
            indicator={selectedIndicator}
            activeIndicators={data.selectedActiveIndicators}
            variant="sheet"
            onApply={(params) => {
              onAddIndicator(selectedIndicator, params);
            }}
            onRemoveInstance={onRemoveIndicator}
          />
        </div>
      ) : (
        <div data-indicator-list-view className="flex min-w-0 flex-col gap-[12px]">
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
