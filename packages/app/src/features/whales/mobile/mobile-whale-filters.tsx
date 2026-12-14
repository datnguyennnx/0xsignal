import { useId, type JSX } from "react";
import type { WhalePositionSort } from "@0xsignal/shared";

import { Surface } from "@/components/surface/surface";
import { Input } from "@/components/ui/input";
import { Segmented, type SegmentedOption } from "@/components/ui/segmented";

import type { SideFilter, WhalePositionFilters } from "../components/whale-filter-defaults";

const SIDE_OPTIONS: readonly SegmentedOption<SideFilter>[] = [
  { value: "all", label: "All" },
  { value: "buy", label: "Long" },
  { value: "sell", label: "Short" },
];

const SORT_OPTIONS: readonly SegmentedOption<WhalePositionSort>[] = [
  { value: "notional", label: "Notional" },
  { value: "pnl", label: "PNL" },
  { value: "funding", label: "Funding" },
];

const ROW_CLASS = "flex min-w-0 items-center gap-1.5";
/* 36px controls: the touch target comes from hit-area/hit-frame, not from forcing the visual height. */
const FILTER_H = "h-[2.25rem]! [--ctl-h:2.25rem]";
const SIDE_H = "h-(--ctl-sm)! [--ctl-h:var(--ctl-sm)]";

interface MobileWhaleFiltersProps {
  filters: WhalePositionFilters;
  onChange: (patch: Partial<WhalePositionFilters>) => void;
  symbolInput: string;
  onSymbolChange: (value: string) => void;
  onSymbolSubmit: () => void;
  symbolUnknown: boolean;
}

export function MobileWhaleFilters({
  filters,
  onChange,
  symbolInput,
  onSymbolChange,
  onSymbolSubmit,
  symbolUnknown,
}: MobileWhaleFiltersProps): JSX.Element {
  const symbolId = useId();
  const hintId = useId();

  return (
    <Surface
      surfaceRole="card"
      data-mobile-whale-filters
      className="flex shrink-0 flex-col gap-1.5 p-2"
    >
      <div data-mobile-whale-filter-grid className={ROW_CLASS}>
        <div className="min-w-0 flex-1">
          <label htmlFor={symbolId} className="sr-only">
            Coin
          </label>
          <Input
            id={symbolId}
            value={symbolInput}
            onChange={(event) => {
              onSymbolChange(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") onSymbolSubmit();
            }}
            placeholder="Coin"
            aria-label="Filter by coin"
            aria-invalid={symbolUnknown}
            autoCapitalize="characters"
            autoCorrect="off"
            enterKeyHint="search"
            spellCheck={false}
            {...(symbolUnknown ? { "aria-describedby": hintId } : {})}
            className={`${FILTER_H} w-full rounded-full! px-2.5`}
          />
        </div>

        <Segmented
          options={SORT_OPTIONS}
          value={filters.sort}
          onValueChange={(sort) => {
            onChange({ sort });
          }}
          aria-label="Sort"
          sizing="intrinsic"
          className={`${FILTER_H} shrink-0 [&_[data-segmented-value]]:px-1.5`}
        />
      </div>

      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className="type-label font-medium text-muted-foreground">Side</span>
        <Segmented
          options={SIDE_OPTIONS}
          value={filters.side}
          onValueChange={(side) => {
            onChange({ side });
          }}
          aria-label="Side"
          sizing="intrinsic"
          className={`${SIDE_H} shrink-0 [&_[data-segmented-value]]:px-2`}
        />
      </div>

      {symbolUnknown && (
        <p id={hintId} className="type-label text-muted-foreground">
          Unknown symbol
        </p>
      )}
    </Surface>
  );
}
