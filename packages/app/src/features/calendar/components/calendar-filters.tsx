import { type JSX, useEffect, useRef, useState } from "react";
import { ChevronDown, Filter } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { ChoiceCardGroup, type ChoiceCardOption } from "@/components/ui/choice-card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MobileSheet } from "@/components/ui/sheet";
import { useFormFactor } from "@/lib/form-factor";

import {
  CATEGORY_LABEL,
  CATEGORY_OPTIONS,
  IMPACT_LABEL,
  IMPACT_OPTIONS,
  isCategoryFilterValue,
  isImpactFilterValue,
  type CalendarCategoryFilterValue,
  type ImpactFilterValue,
} from "./calendar-filters-model";

export type { CalendarCategoryFilterValue, ImpactFilterValue } from "./calendar-filters-model";

export interface CalendarCategoryFilterProps {
  value: CalendarCategoryFilterValue;
  impact: ImpactFilterValue;
  onChange: (v: CalendarCategoryFilterValue) => void;
  onImpactChange: (v: ImpactFilterValue) => void;
}

const CATEGORY_DOT_CLASS: Record<CalendarCategoryFilterValue, string> = {
  all: "bg-muted-foreground/40",
  macro: "bg-(--data-series-1)",
  fx: "bg-(--data-series-2)",
  crypto: "bg-(--data-series-3)",
};

const GROUP_HEADING_CLASS =
  "px-(--control-px) pt-(--space-2) pb-(--space-1) type-label text-muted-foreground";

function triggerLabel(value: CalendarCategoryFilterValue, impact: ImpactFilterValue): string {
  return impact === "all"
    ? CATEGORY_LABEL[value]
    : `${CATEGORY_LABEL[value]} · ${IMPACT_LABEL[impact]}`;
}

function GroupHeading({ children }: { children: string }): JSX.Element {
  return <div className={GROUP_HEADING_CLASS}>{children}</div>;
}

function CategoryDot({ category }: { category: CalendarCategoryFilterValue }): JSX.Element {
  return (
    <span
      aria-hidden="true"
      data-category-dot={category}
      className={cn("size-2 shrink-0 rounded-full", CATEGORY_DOT_CLASS[category])}
    />
  );
}

const CATEGORY_CARD_OPTIONS: readonly ChoiceCardOption[] = CATEGORY_OPTIONS.map((category) => ({
  value: category,
  label: CATEGORY_LABEL[category],
  leading: <CategoryDot category={category} />,
}));

const IMPACT_CARD_OPTIONS: readonly ChoiceCardOption[] = IMPACT_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
}));

interface CategoryRadiosProps {
  value: CalendarCategoryFilterValue;
  onChange: (v: CalendarCategoryFilterValue) => void;
}

function CategoryRadios({ value, onChange }: CategoryRadiosProps): JSX.Element {
  return (
    <DropdownMenuRadioGroup
      aria-label="Event category"
      value={value}
      onValueChange={(next: string) => {
        if (isCategoryFilterValue(next)) onChange(next);
      }}
    >
      {CATEGORY_OPTIONS.map((category) => (
        <DropdownMenuRadioItem key={category} value={category} closeOnClick>
          {CATEGORY_LABEL[category]}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}

interface ImpactRadiosProps {
  value: ImpactFilterValue;
  onChange: (v: ImpactFilterValue) => void;
}

function ImpactRadios({ value, onChange }: ImpactRadiosProps): JSX.Element {
  return (
    <DropdownMenuRadioGroup
      aria-label="Event impact"
      value={value}
      onValueChange={(next: string) => {
        if (isImpactFilterValue(next)) onChange(next);
      }}
    >
      {IMPACT_OPTIONS.map((option) => (
        <DropdownMenuRadioItem key={option.value} value={option.value} closeOnClick>
          {option.label}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}

interface CompactFilterSheetProps {
  value: CalendarCategoryFilterValue;
  impact: ImpactFilterValue;
  onChange: (v: CalendarCategoryFilterValue) => void;
  onImpactChange: (v: ImpactFilterValue) => void;
  onClose: () => void;
}

function CompactFilterSheet({
  value,
  impact,
  onChange,
  onImpactChange,
  onClose,
}: CompactFilterSheetProps): JSX.Element {
  return (
    <MobileSheet
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Filters"
      detent="medium"
      sheet="calendar-filter"
      footer={
        <Button type="button" variant="secondary" className="w-full" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="flex flex-col gap-(--space-4)">
        <div className="flex flex-col gap-(--space-2)">
          <GroupHeading>Category</GroupHeading>
          <ChoiceCardGroup
            label="Category"
            value={value}
            options={CATEGORY_CARD_OPTIONS}
            onSelect={(next) => {
              if (isCategoryFilterValue(next)) onChange(next);
            }}
          />
        </div>
        <div className="flex flex-col gap-(--space-2)">
          <GroupHeading>Impact</GroupHeading>
          <ChoiceCardGroup
            label="Impact"
            value={impact}
            options={IMPACT_CARD_OPTIONS}
            onSelect={(next) => {
              if (isImpactFilterValue(next)) onImpactChange(next);
            }}
          />
        </div>
      </div>
    </MobileSheet>
  );
}

export function CalendarCategoryFilter({
  value,
  impact,
  onChange,
  onImpactChange,
}: CalendarCategoryFilterProps): JSX.Element {
  const isCompact = useFormFactor() !== "expanded";
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const shouldRestoreFocus = useRef(false);

  useEffect(() => {
    if (open) {
      shouldRestoreFocus.current = true;
      return;
    }
    if (!shouldRestoreFocus.current) return;
    shouldRestoreFocus.current = false;
    triggerRef.current?.focus();
  }, [open]);

  const triggerContent = (
    <>
      <Filter className="size-icon-sm opacity-60" />
      {triggerLabel(value, impact)}
      <ChevronDown className="size-icon-sm opacity-60" />
    </>
  );

  if (isCompact) {
    return (
      <>
        <Button
          ref={triggerRef}
          variant="outline"
          className="gap-1"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => {
            setOpen(true);
          }}
        >
          {triggerContent}
        </Button>
        {open && (
          <CompactFilterSheet
            value={value}
            impact={impact}
            onChange={onChange}
            onImpactChange={onImpactChange}
            onClose={() => {
              setOpen(false);
            }}
          />
        )}
      </>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" className="gap-1" />}>
        {triggerContent}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <CategoryRadios value={value} onChange={onChange} />
        <GroupHeading>Impact</GroupHeading>
        <ImpactRadios value={impact} onChange={onImpactChange} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
