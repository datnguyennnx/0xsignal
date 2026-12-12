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

const CONTROL_CLASS =
  "h-(--control-h) min-h-(--hit-min) [--r-cap:calc(var(--radius-panel)-0.75rem)]";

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
      className="flex shrink-0 flex-col gap-2 p-3"
    >
      <div
        data-mobile-whale-filter-grid
        className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] items-end gap-2"
      >
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor={symbolId} className="type-label font-medium text-muted-foreground">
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
            placeholder="e.g. BTC"
            aria-label="Filter by coin"
            aria-invalid={symbolUnknown}
            autoCapitalize="characters"
            autoCorrect="off"
            enterKeyHint="search"
            spellCheck={false}
            {...(symbolUnknown ? { "aria-describedby": hintId } : {})}
            className={`${CONTROL_CLASS} w-full rounded-[calc(var(--radius-panel)-0.75rem)]!`}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-1">
          <span className="type-label font-medium text-muted-foreground">Side</span>
          <Segmented
            options={SIDE_OPTIONS}
            value={filters.side}
            onValueChange={(side) => {
              onChange({ side });
            }}
            aria-label="Side"
            sizing="fill"
            className={`${CONTROL_CLASS} [&_[data-segmented-value]]:px-1`}
          />
        </div>
      </div>

      {symbolUnknown && (
        <p id={hintId} className="type-label text-muted-foreground">
          Unknown symbol
        </p>
      )}

      <div className="flex flex-col gap-1">
        <span className="type-label font-medium text-muted-foreground">Sort</span>
        <Segmented
          options={SORT_OPTIONS}
          value={filters.sort}
          onValueChange={(sort) => {
            onChange({ sort });
          }}
          aria-label="Sort"
          sizing="fill"
          className={CONTROL_CLASS}
        />
      </div>
    </Surface>
  );
}
