import { useId, useState } from "react";
import { ArrowUpDown, Check } from "lucide-react";

import { MobileSheet } from "@/components/ui/sheet";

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
  const [open, setOpen] = useState(false);
  const name = useId();
  const current = currentOption(sort);

  return (
    <>
      <button
        type="button"
        aria-label={`Sort: ${current.label}`}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
        }}
        className="hit-area focus-ring press inline-flex h-(--control-h) shrink-0 items-center gap-1 rounded-control bg-(--control-hover-bg) px-2.5 type-label font-medium text-foreground"
        data-market-sort=""
      >
        <ArrowUpDown className="size-icon-sm text-muted-foreground" aria-hidden="true" />
        <span>{current.short}</span>
      </button>

      <MobileSheet open={open} onOpenChange={setOpen} title="Sort markets" detent="compact">
        <div role="radiogroup" aria-label="Sort markets" className="flex min-w-0 flex-col">
          {SORT_OPTIONS.map((option) => {
            const checked = option.by === sort.by && option.desc === sort.desc;
            return (
              <label
                key={option.key}
                className="focus-has press flex min-h-(--hit-min) w-full cursor-pointer items-center justify-between gap-3 border-b border-border/40 px-1 py-2.5 text-left last:border-b-0"
              >
                <input
                  type="radio"
                  name={name}
                  value={option.key}
                  checked={checked}
                  onChange={() => {
                    onSortChange({ by: option.by, desc: option.desc });
                    setOpen(false);
                  }}
                  className="sr-only"
                />
                <span className="type-body">{option.label}</span>
                {checked && <Check className="size-icon text-info" aria-hidden="true" />}
              </label>
            );
          })}
        </div>
      </MobileSheet>
    </>
  );
}
