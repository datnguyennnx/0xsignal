import { useState, useCallback } from "react";
import type { ActiveIndicator, IndicatorConfig } from "@0xsignal/shared";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useIndicatorModalData } from "../hooks/use-indicator-modal-data";
import { isIndicatorExplorerHidden } from "../lib/indicator-explorer";
import {
  IndicatorModalCategoryList,
  type IndicatorCategory,
} from "./indicator-modal-category-list";
import { IndicatorModalDetail } from "./indicator-modal-detail";
import { IndicatorModalEmptyState } from "./indicator-modal-empty-state";
import { IndicatorModalExplorer } from "./indicator-modal-explorer";

interface IndicatorModalProps {
  activeIndicators: ActiveIndicator[];
  onAddIndicator: (indicator: IndicatorConfig, params?: Record<string, number>) => void;
  onRemoveIndicator: (indicatorId: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface IndicatorModalBodyProps {
  activeIndicators: ActiveIndicator[];
  onAddIndicator: (indicator: IndicatorConfig, params?: Record<string, number>) => void;
  onRemoveIndicator: (indicatorId: string) => void;
  category: IndicatorCategory;
  selectedId: string | null;
  query: string;
  onSelectCategory: (category: IndicatorCategory) => void;
  onQueryChange: (query: string) => void;
  onSelectIndicator: (indicatorId: string) => void;
}

export function IndicatorModal({
  activeIndicators,
  onAddIndicator,
  onRemoveIndicator,
  open,
  onOpenChange,
}: IndicatorModalProps) {
  const [category, setCategory] = useState<IndicatorCategory>("active");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const handleOpenChange = useCallback(
    (next: boolean) => {
      onOpenChange(next);
      if (!next) setSelectedId(null);
    },
    [onOpenChange],
  );

  const handleSelectCategory = useCallback((next: IndicatorCategory) => {
    setCategory(next);
    setQuery("");
    setSelectedId(null);
  }, []);

  const handleQueryChange = useCallback((next: string) => {
    setQuery(next);
  }, []);

  const handleSelectIndicator = useCallback((indicatorId: string) => {
    setSelectedId(indicatorId);
  }, []);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent layout="workspace">
        <DialogTitle className="sr-only">Indicator Settings</DialogTitle>

        {open ? (
          <IndicatorModalBody
            activeIndicators={activeIndicators}
            onAddIndicator={onAddIndicator}
            onRemoveIndicator={onRemoveIndicator}
            category={category}
            selectedId={selectedId}
            query={query}
            onSelectCategory={handleSelectCategory}
            onQueryChange={handleQueryChange}
            onSelectIndicator={handleSelectIndicator}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function IndicatorModalBody({
  activeIndicators,
  onAddIndicator,
  onRemoveIndicator,
  category,
  selectedId,
  query,
  onSelectCategory,
  onQueryChange,
  onSelectIndicator,
}: IndicatorModalBodyProps) {
  const data = useIndicatorModalData({ activeIndicators, category, query, selectedId });

  const explorerHidden = isIndicatorExplorerHidden(
    category,
    data.activeIndicatorCount,
    data.normalizedQuery,
  );

  return (
    <div className="@container flex h-full min-h-0 flex-col">
      <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-border overflow-y-auto @min-[72rem]:grid-cols-[minmax(11rem,16rem)_minmax(15rem,18rem)_minmax(0,1fr)_minmax(15rem,19rem)] @min-[72rem]:divide-x @min-[72rem]:divide-y-0 @min-[72rem]:overflow-hidden">
        <IndicatorModalCategoryList
          category={category}
          counts={data.categoryCounts}
          onSelectCategory={onSelectCategory}
        />

        <IndicatorModalExplorer
          category={category}
          activeIndicatorCount={data.activeIndicatorCount}
          searchId={data.searchId}
          query={query}
          normalizedQuery={data.normalizedQuery}
          indicators={data.indicators}
          selectedIndicator={data.selectedIndicator}
          activeByBaseId={data.activeByBaseId}
          onQueryChange={onQueryChange}
          onSelectIndicator={onSelectIndicator}
        />

        {data.selectedIndicator && (
          <IndicatorModalDetail
            indicator={data.selectedIndicator}
            activeIndicators={data.selectedActiveIndicators}
            onAddIndicator={onAddIndicator}
            onRemoveIndicator={onRemoveIndicator}
          />
        )}

        {data.selectedIndicator === null && (
          <IndicatorModalEmptyState
            normalizedQuery={data.normalizedQuery}
            explorerHidden={explorerHidden}
            onClearSearch={() => {
              onQueryChange("");
            }}
            onBrowseOverlays={() => {
              onSelectCategory("overlays");
            }}
          />
        )}
      </div>
    </div>
  );
}
