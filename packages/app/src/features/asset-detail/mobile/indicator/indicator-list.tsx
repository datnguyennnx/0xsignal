import type { ActiveIndicator, IndicatorConfig } from "@0xsignal/shared";

import { IndicatorRow } from "./indicator-row";

interface IndicatorListProps {
  indicators: IndicatorConfig[];
  activeByBaseId: Map<string, ActiveIndicator[]>;
  selectedId: string | null;
  onConfigure: (indicatorId: string) => void;
  onToggle: (indicator: IndicatorConfig) => void;
}

export function IndicatorList({
  indicators,
  activeByBaseId,
  selectedId,
  onConfigure,
  onToggle,
}: IndicatorListProps) {
  return (
    <ul data-indicator-list className="flex min-w-0 flex-col gap-0.5">
      {indicators.map((indicator) => (
        <IndicatorRow
          key={indicator.id}
          indicator={indicator}
          activeCount={activeByBaseId.get(indicator.id)?.length ?? 0}
          selected={selectedId === indicator.id}
          onConfigure={onConfigure}
          onToggle={onToggle}
        />
      ))}
    </ul>
  );
}
