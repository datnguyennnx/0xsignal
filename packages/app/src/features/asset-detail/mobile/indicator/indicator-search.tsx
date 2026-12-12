import { Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface IndicatorSearchProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
}

export function IndicatorSearch({ id, value, onChange }: IndicatorSearchProps) {
  return (
    <div data-indicator-search className="relative shrink-0">
      <label htmlFor={id} className="flex min-h-(--hit-min) min-w-0 items-center">
        <span className="sr-only">Search indicators</span>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-icon -translate-y-1/2 text-muted-foreground"
        />
        <Input
          id={id}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          placeholder="Search indicators"
          className="min-w-0 rounded-control pl-9 pr-10 text-[1rem]!"
        />
      </label>
      {value === "" ? null : (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Clear search"
          onClick={() => {
            onChange("");
          }}
          className="absolute top-1/2 right-1 size-(--control-h-sm) -translate-y-1/2 text-muted-foreground"
        >
          <X aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
