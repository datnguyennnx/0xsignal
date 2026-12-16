import { Picker } from "@/components/ui/picker";

import type { MarketSort } from "./market-picker-sort";

interface MarketSortOption extends MarketSort {
  readonly key: string;
  readonly label: string;
  readonly short: string;
}

const SORT_OPTIONS: readonly MarketSortOption[] = [
  { key: "name-asc", label: "Name A–Z", short: "A–Z", by: "name", desc: false },
  { key: "name-desc", label: "Name Z–A", short: "Z–A", by: "name", desc: true },
  {
    key: "change-desc",
    label: "24h change: high to low",
    short: "24h ↓",
    by: "change",
    desc: true,
  },
  {
    key: "change-asc",
    label: "24h change: low to high",
    short: "24h ↑",
    by: "change",
    desc: false,
  },
];

function currentOption(sort: MarketSort): MarketSortOption {
  return (
    SORT_OPTIONS.find((option) => option.by === sort.by && option.desc === sort.desc) ??
    SORT_OPTIONS[0]
  );
}

interface MarketSortControlProps {
  readonly sort: MarketSort;
  readonly onSortChange: (sort: MarketSort) => void;
}

export function MarketSortControl({ sort, onSortChange }: MarketSortControlProps) {
  const current = currentOption(sort);

  return (
    <Picker
      label={`Sort: ${current.label}`}
      value={current.key}
      options={SORT_OPTIONS.map((option) => ({
        value: option.key,
        label: option.short,
        description: option.label,
      }))}
      onChange={(next) => {
        const option = SORT_OPTIONS.find((candidate) => candidate.key === next);
        if (option !== undefined) onSortChange({ by: option.by, desc: option.desc });
      }}
      presentation="choice"
      className="shrink-0 rounded-control bg-(--control-hover-bg) px-2.5 type-label font-medium"
    />
  );
}
