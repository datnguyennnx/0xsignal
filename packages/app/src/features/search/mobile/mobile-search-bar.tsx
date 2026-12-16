import { useCallback, useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

import { useKeyboardInset } from "@/components/overlays/sheet-contract";

interface MobileSearchBarProps {
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly onClear: () => void;
}

const ROOT_CLASS =
  "fixed inset-x-(--float-inset) bottom-(--nav-bottom) z-(--z-nav) flex min-w-0 items-center gap-2";
const PILL_CLASS =
  "focus-within flex h-(--nav-h) min-w-0 flex-1 items-center gap-2 rounded-(--nav-r) bg-(--surface-elevated) px-3 shadow-(--shadow-e2)";
const ROUND_BUTTON_CLASS =
  "focus-ring press flex size-(--nav-h) shrink-0 items-center justify-center rounded-full bg-(--surface-elevated) text-muted-foreground shadow-(--shadow-e2)";

export function MobileSearchBar({ query, onQueryChange, onClear }: MobileSearchBarProps) {
  const keyboardInset = useKeyboardInset();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [focused, setFocused] = useState(false);
  const active = focused || query !== "";

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const cancel = useCallback(() => {
    onClear();
    inputRef.current?.blur();
    setFocused(false);
  }, [onClear]);

  return (
    <div
      data-slot="mobile-search-bar"
      className={ROOT_CLASS}
      style={keyboardInset > 0 ? { bottom: keyboardInset } : undefined}
    >
      <div data-slot="mobile-search-pill" className={PILL_CLASS}>
        <Search
          aria-hidden="true"
          className="pointer-events-none size-icon shrink-0 text-muted-foreground"
          strokeWidth={1.75}
        />
        <input
          ref={inputRef}
          type="search"
          value={query}
          autoComplete="off"
          aria-label="Search markets and pages"
          placeholder="Search markets and pages"
          onFocus={() => {
            setFocused(true);
          }}
          onBlur={() => {
            setFocused(false);
          }}
          onChange={(event) => {
            onQueryChange(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            if (query === "") {
              inputRef.current?.blur();
              return;
            }
            onClear();
          }}
          className="h-full min-w-0 flex-1 appearance-none border-0 bg-transparent p-0 type-control text-foreground shadow-none outline-none ring-0 placeholder:text-muted-foreground focus:outline-none focus-visible:shadow-none focus-visible:active:shadow-none active:shadow-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
        />
        {query !== "" && (
          <button
            type="button"
            aria-label="Clear search"
            onPointerDown={(event) => {
              event.preventDefault();
            }}
            onClick={onClear}
            className="focus-ring press flex size-(--nav-slot-h) shrink-0 items-center justify-center rounded-full text-muted-foreground"
          >
            <X aria-hidden="true" className="size-icon" strokeWidth={1.75} />
          </button>
        )}
      </div>
      {active && (
        <button
          type="button"
          aria-label="Cancel search"
          onClick={cancel}
          className={ROUND_BUTTON_CLASS}
        >
          <X aria-hidden="true" className="size-icon" strokeWidth={1.75} />
        </button>
      )}
    </div>
  );
}
