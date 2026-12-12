import { SearchX, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { IndicatorCategory } from "@/features/chart/components/indicator-modal-category-list";

import { IndicatorEmpty } from "./indicator-empty";

interface IndicatorSheetEmptyProps {
  readonly category: IndicatorCategory;
  readonly trimmedQuery: string;
  readonly onShowAll: () => void;
  readonly onBrowse: () => void;
}

export function IndicatorSheetEmpty({
  category,
  trimmedQuery,
  onShowAll,
  onBrowse,
}: IndicatorSheetEmptyProps) {
  if (trimmedQuery.length > 0) {
    return (
      <IndicatorEmpty
        icon={<SearchX className="size-icon" aria-hidden="true" />}
        title="No matches"
        description={`Nothing matches "${trimmedQuery}".`}
        action={
          <Button variant="secondary" onClick={onShowAll}>
            Show all
          </Button>
        }
      />
    );
  }

  if (category === "active") {
    return (
      <IndicatorEmpty
        icon={<Sparkles className="size-icon" aria-hidden="true" />}
        title="No active indicators"
        description="Add an overlay or oscillator to start building this chart."
        action={
          <Button variant="secondary" onClick={onBrowse}>
            Browse indicators
          </Button>
        }
      />
    );
  }

  return (
    <IndicatorEmpty
      icon={<Sparkles className="size-icon" aria-hidden="true" />}
      title="No indicators here"
      description="No indicators available in this category."
    />
  );
}
