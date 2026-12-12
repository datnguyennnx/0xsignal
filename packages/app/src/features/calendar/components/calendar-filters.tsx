import { useId, useState, type JSX } from "react";
import { Check, ChevronDown, Filter } from "lucide-react";
import { cn } from "cn";

import { MobileSheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useFormFactor } from "@/lib/form-factor";

import {
  CATEGORY_LABEL,
  CATEGORY_OPTIONS,
  isCategoryFilterValue,
  type CalendarCategoryFilterValue,
} from "./calendar-filters-model";

export type { CalendarCategoryFilterValue } from "./calendar-filters-model";

export interface CalendarCategoryFilterProps {
  value: CalendarCategoryFilterValue;
  onChange: (v: CalendarCategoryFilterValue) => void;
}

const ROW_CLASS =
  "flex min-h-11 cursor-pointer select-none items-center gap-(--control-gap) rounded-control px-(--control-px) type-control focus-has hover:bg-(--state-hover-fill)";

export function CalendarCategoryFilter({
  value,
  onChange,
}: CalendarCategoryFilterProps): JSX.Element {
  const formFactor = useFormFactor();
  const [isOpen, setIsOpen] = useState(false);
  const groupName = useId();

  if (formFactor === "expanded") {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" className="gap-1" />}>
          <Filter className="size-icon-sm opacity-60" />
          {CATEGORY_LABEL[value]}
          <ChevronDown className="size-icon-sm opacity-60" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup
            value={value}
            onValueChange={(next: string) => {
              if (isCategoryFilterValue(next)) onChange(next);
            }}
          >
            {CATEGORY_OPTIONS.map((category) => (
              <DropdownMenuRadioItem key={category} value={category}>
                {CATEGORY_LABEL[category]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <>
      <Button
        variant="outline"
        className="gap-1"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => {
          setIsOpen(true);
        }}
      >
        <Filter className="size-icon-sm opacity-60" />
        {CATEGORY_LABEL[value]}
        <ChevronDown className="size-icon-sm opacity-60" />
      </Button>

      <MobileSheet open={isOpen} onOpenChange={setIsOpen} title="Filter events" detent="compact">
        <div
          role="radiogroup"
          aria-label="Event category"
          className="flex flex-col gap-(--space-1)"
        >
          {CATEGORY_OPTIONS.map((category) => {
            const isSelected = category === value;
            return (
              <label key={category} className={cn(ROW_CLASS, isSelected && "bg-(--selected-fill)")}>
                <input
                  type="radio"
                  name={groupName}
                  value={category}
                  checked={isSelected}
                  onChange={() => {
                    onChange(category);
                    setIsOpen(false);
                  }}
                  onClick={() => {
                    if (isSelected) setIsOpen(false);
                  }}
                  className="sr-only"
                />
                <span className="min-w-0 flex-1">{CATEGORY_LABEL[category]}</span>
                {isSelected && <Check className="size-icon" aria-hidden="true" />}
              </label>
            );
          })}
        </div>
      </MobileSheet>
    </>
  );
}
