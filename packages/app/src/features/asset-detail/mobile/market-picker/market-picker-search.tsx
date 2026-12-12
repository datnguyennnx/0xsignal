import { useId } from "react";
import { Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";

interface MarketPickerSearchProps {
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly onClear: () => void;
}

export function MarketPickerSearch({ query, onQueryChange, onClear }: MarketPickerSearchProps) {
  const searchId = useId();

  return (
    <div className="relative min-w-0">
      <label htmlFor={searchId} className="flex min-h-(--hit-min) min-w-0 items-center">
        <span className="sr-only">Search markets</span>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-icon -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id={searchId}
          type="search"
          value={query}
          autoComplete="off"
          placeholder="Search markets"
          onChange={(event) => {
            onQueryChange(event.target.value);
          }}
          className="min-w-0 pr-10 pl-9"
        />
      </label>
      {query !== "" && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={onClear}
          className="hit-area focus-ring press absolute right-1 top-1/2 flex size-(--control-h-sm) -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground"
        >
          <X className="size-icon" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
