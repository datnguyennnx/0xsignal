import * as React from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { ChoiceCardGroup } from "@/components/ui/choice-card";
import { MobileSheet } from "@/components/ui/sheet";

export const PICKER_SEARCH_THRESHOLD = 12;

export interface PickerOption {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
  readonly leading?: React.ReactNode;
  readonly disabled?: boolean;
  readonly section?: string;
}

export type PickerPresentation = "inline" | "choice" | "menu" | "search" | "navigation" | "confirm";

export type PickerSheetKind = "auto" | Exclude<PickerPresentation, "navigation" | "confirm">;

export type PickerTriggerVariant = "chip" | "row";

const SHEET_CLASS = "[&_[data-sheet-header]_h2]:text-(length:--sheet-title)";

const CHIP_TRIGGER_CLASS =
  "hit-area focus-ring motion-control press inline-flex h-9 max-w-[40%] min-w-0 shrink-0 items-center justify-center gap-1 rounded-md bg-(--option-card-bg) px-2.5 text-[length:var(--text-data)] font-semibold tabular-nums text-foreground select-none disabled:pointer-events-none disabled:opacity-(--state-disabled-opacity)";

const ROW_TRIGGER_CLASS =
  "hit-area focus-ring motion-control press flex min-h-[3.25rem] w-full items-center justify-between gap-3 rounded-(--r-inner) px-3 text-left text-[length:var(--text-body)] text-foreground disabled:pointer-events-none disabled:opacity-(--state-disabled-opacity)";

const MUTED_DETAIL_CLASS = "min-w-0 truncate text-[length:var(--text-label)] text-muted-foreground";

const OPTION_CLASS =
  "relative flex min-h-[3.25rem] w-full cursor-pointer items-center justify-between gap-3 rounded-(--r-inner) border-2 border-transparent px-3 text-left text-[length:var(--text-body)] leading-[1.375rem] text-foreground select-none transition-colors duration-150 ease-out hover:bg-(--state-hover-fill) active:bg-(--menu-pressed-fill) motion-reduce:transition-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-0 has-[:focus-visible]:outline-(--focus-color)";

const OPTION_SELECTED_CLASS =
  "border-(--choice-card-border-selected) bg-(--choice-card-fill-selected) font-semibold hover:bg-(--choice-card-fill-selected)";
const OPTION_SEPARATOR_CLASS = "ms-3 h-px bg-border/40";

interface OptionRowProps {
  readonly name: string;
  readonly option: PickerOption;
  readonly selected: boolean;
  readonly onSelect: (value: string) => void;
}

function OptionRow({ name, option, selected, onSelect }: OptionRowProps) {
  return (
    <label
      data-slot="picker-option"
      data-selected={selected ? "true" : undefined}
      className={cn(OPTION_CLASS, selected && OPTION_SELECTED_CLASS)}
    >
      <input
        type="radio"
        name={name}
        value={option.value}
        checked={selected}
        disabled={option.disabled === true}
        onChange={() => {
          onSelect(option.value);
        }}
        className="sr-only"
      />
      <span className="flex min-w-0 flex-1 items-center gap-2">
        {option.leading !== undefined && (
          <span
            aria-hidden="true"
            data-slot="picker-option-leading"
            className="flex size-2 shrink-0 items-center justify-center"
          >
            {option.leading}
          </span>
        )}
        <span className="flex min-w-0 flex-col">
          <span className="min-w-0 truncate">{option.label}</span>
          {option.description !== undefined && (
            <span data-slot="picker-option-description" className={MUTED_DETAIL_CLASS}>
              {option.description}
            </span>
          )}
        </span>
      </span>
    </label>
  );
}

interface PickerEmptyProps {
  readonly message: string;
}

function PickerEmpty({ message }: PickerEmptyProps) {
  return (
    <output data-slot="picker-empty" className="px-3 py-6 text-center text-muted-foreground">
      {message}
    </output>
  );
}

interface OptionGroupProps {
  readonly label: string;
  readonly labelId?: string | undefined;
  readonly groupId?: string | undefined;
  readonly value: string;
  readonly options: readonly PickerOption[];
  readonly noneLabel?: string | undefined;
  readonly emptyMessage?: string | undefined;
  readonly focusOnMount?: boolean;
  readonly onSelect: (value: string) => void;
}

function OptionGroup({
  label,
  labelId,
  groupId,
  value,
  options,
  noneLabel,
  emptyMessage,
  focusOnMount = true,
  onSelect,
}: OptionGroupProps) {
  const name = React.useId();
  const groupRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!focusOnMount) return;
    const group = groupRef.current;
    if (group === null) return;
    const checked = group.querySelector<HTMLInputElement>('input[type="radio"]:checked');
    const first = group.querySelector<HTMLInputElement>('input[type="radio"]:not([disabled])');
    (checked ?? first)?.focus({ preventScroll: true });
  }, [focusOnMount]);

  const rows: readonly PickerOption[] =
    noneLabel === undefined ? options : [{ value: "", label: noneLabel }, ...options];
  const emptyText = rows.length === 0 ? emptyMessage : undefined;

  return (
    <div
      ref={groupRef}
      id={groupId}
      role="radiogroup"
      aria-label={labelId === undefined ? label : undefined}
      aria-labelledby={labelId}
      data-slot="picker-options"
      className="flex flex-col"
    >
      {emptyText === undefined ? null : <PickerEmpty message={emptyText} />}
      {rows.map((option, index) => (
        <React.Fragment key={option.value}>
          {index > 0 ? (
            <span
              aria-hidden="true"
              data-slot="picker-option-separator"
              className={OPTION_SEPARATOR_CLASS}
            />
          ) : null}
          <OptionRow
            name={name}
            option={option}
            selected={option.value === value}
            onSelect={onSelect}
          />
        </React.Fragment>
      ))}
    </div>
  );
}

function matchesQuery(option: PickerOption, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle === "") return true;
  if (option.label.toLowerCase().includes(needle)) return true;
  return option.description?.toLowerCase().includes(needle) ?? false;
}

interface PickerSearchFieldProps {
  readonly label: string;
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
}

function PickerSearchField({ label, query, onQueryChange }: PickerSearchFieldProps) {
  return (
    <div data-slot="picker-search" className="relative flex items-center pb-1">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute start-3 size-icon-sm text-muted-foreground"
      />
      <input
        type="search"
        value={query}
        aria-label={`Search ${label}`}
        autoComplete="off"
        data-slot="picker-search-input"
        onInput={(event) => {
          onQueryChange(event.currentTarget.value);
        }}
        className="focus-ring h-9 w-full min-w-0 appearance-none rounded-(--r-inner) bg-(--option-card-bg) ps-9 pe-10 text-[length:var(--text-data)] text-foreground"
      />
      {query !== "" && (
        <button
          type="button"
          aria-label="Clear search"
          data-slot="picker-search-clear"
          onClick={() => {
            onQueryChange("");
          }}
          className="hit-area focus-ring absolute end-1 flex size-8 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
        >
          <X aria-hidden="true" className="size-icon-sm" />
        </button>
      )}
    </div>
  );
}

interface PickerCardSheetBodyProps {
  readonly label: string;
  readonly value: string;
  readonly options: readonly PickerOption[];
  readonly search: boolean;
  readonly groupId: string | undefined;
  readonly noneLabel: string | undefined;
  readonly onSelect: (value: string) => void;
}

function PickerCardSheetBody({
  label,
  value,
  options,
  search,
  groupId,
  noneLabel,
  onSelect,
}: PickerCardSheetBodyProps) {
  const [query, setQuery] = React.useState("");
  const visible = search ? options.filter((option) => matchesQuery(option, query)) : options;

  return (
    <>
      {search ? <PickerSearchField label={label} query={query} onQueryChange={setQuery} /> : null}
      <ChoiceCardGroup
        label={label}
        id={groupId}
        value={value}
        options={visible}
        noneLabel={noneLabel}
        onSelect={onSelect}
      />
      {visible.length === 0 ? <PickerEmpty message={search ? "No matches" : "No options"} /> : null}
    </>
  );
}

export interface PickerConfirmSheetProps {
  readonly label: string;
  readonly title?: React.ReactNode;
  readonly description?: string | undefined;
  readonly value: string;
  readonly options: readonly PickerOption[];
  readonly noneLabel?: string | undefined;
  readonly groupId?: string | undefined;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly pending?: boolean;
  readonly onConfirm: (value: string) => void;
  readonly onClose: () => void;
}

export function PickerConfirmSheet({
  label,
  title,
  description,
  value,
  options,
  noneLabel,
  groupId,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  pending = false,
  onConfirm,
  onClose,
}: PickerConfirmSheetProps) {
  const [draft, setDraft] = React.useState(value);

  return (
    <MobileSheet
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={title ?? label}
      description={description}
      detent="medium"
      sheet="picker-confirm"
      className={SHEET_CLASS}
      footer={
        <div className="flex gap-(--control-gap)">
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            type="button"
            className="flex-1"
            disabled={pending}
            onClick={() => {
              onConfirm(draft);
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <OptionGroup
        label={label}
        groupId={groupId}
        value={draft}
        options={options}
        noneLabel={noneLabel}
        onSelect={setDraft}
      />
    </MobileSheet>
  );
}

interface PickerStaticProps {
  readonly label: string;
  readonly value: string;
  readonly variant: PickerTriggerVariant;
  readonly className?: string | undefined;
}

/** A picker with one choice cannot change: show the value with no trigger and no menu. */
function PickerStatic({ label, value, variant, className }: PickerStaticProps) {
  if (variant === "row") {
    return (
      <span
        data-slot="picker-static"
        data-variant="row"
        className={cn(
          "flex min-h-[3.25rem] w-full items-center justify-between gap-3 rounded-(--r-inner) px-3 text-[length:var(--text-body)] text-foreground",
          className,
        )}
      >
        <span className="min-w-0 truncate">{label}</span>
        <span data-slot="picker-static-value" className="min-w-0 truncate text-muted-foreground">
          {value}
        </span>
      </span>
    );
  }

  return (
    <span
      data-slot="picker-static"
      data-variant="chip"
      className={cn(
        "inline-flex h-9 max-w-full min-w-0 items-center justify-center gap-1 rounded-md bg-(--option-card-bg) px-2.5 text-[length:var(--text-data)] font-semibold tabular-nums text-foreground",
        className,
      )}
    >
      <span className="sr-only">{label}: </span>
      <span data-slot="picker-static-value" className="min-w-0 truncate">
        {value}
      </span>
    </span>
  );
}

export interface PickerProps extends Omit<
  React.ComponentProps<"button">,
  | "children"
  | "type"
  | "value"
  | "onChange"
  | "role"
  | "aria-haspopup"
  | "aria-expanded"
  | "aria-controls"
  | "title"
> {
  readonly label: string;
  readonly title?: React.ReactNode;
  readonly value: string;
  readonly options: readonly PickerOption[];
  readonly onChange: (value: string) => void;
  readonly variant?: PickerTriggerVariant;
  readonly presentation?: PickerSheetKind;
  readonly noneLabel?: string;
  readonly searchable?: boolean;
  readonly placeholder?: string;
  readonly groupId?: string;
}

type PickerMode = "static" | Exclude<PickerSheetKind, "auto">;

const STATIC_PRESENTATIONS: ReadonlySet<PickerSheetKind> = new Set(["auto", "choice", "inline"]);

function pickerMode(
  presentation: PickerSheetKind,
  searchable: boolean,
  optionCount: number,
  hasNone: boolean,
): PickerMode {
  if (optionCount + (hasNone ? 1 : 0) <= 1 && STATIC_PRESENTATIONS.has(presentation)) {
    return "static";
  }
  if (presentation !== "auto") return presentation;
  return searchable || optionCount > PICKER_SEARCH_THRESHOLD ? "search" : "choice";
}

interface DisplayLabelArgs {
  readonly selected: PickerOption | undefined;
  readonly value: string;
  readonly noneLabel: string | undefined;
  readonly placeholder: string | undefined;
}

function displayLabel({ selected, value, noneLabel, placeholder }: DisplayLabelArgs): string {
  if (selected !== undefined) return selected.label;
  if (value === "") return noneLabel ?? placeholder ?? value;
  return placeholder ?? value;
}

function staticValue(displayValue: string): string {
  return displayValue === "" ? "—" : displayValue;
}

function triggerName(label: string, displayValue: string): string {
  if (displayValue === "") return label;
  return `${label}: ${displayValue}`;
}

function PickerChevron() {
  return (
    <ChevronDown
      aria-hidden="true"
      data-slot="picker-chevron"
      className="size-icon-sm shrink-0 text-muted-foreground"
    />
  );
}

interface PickerTriggerContentProps {
  readonly label: string;
  readonly displayValue: string;
  readonly variant: PickerTriggerVariant;
}

function PickerTriggerContent({ label, displayValue, variant }: PickerTriggerContentProps) {
  if (variant === "row") {
    return (
      <>
        <span className="min-w-0 truncate">{label}</span>
        <span className="flex min-w-0 items-center gap-1">
          <span className="min-w-0 truncate">{displayValue}</span>
          <PickerChevron />
        </span>
      </>
    );
  }

  return (
    <>
      <span className="min-w-0 truncate">{displayValue}</span>
      <PickerChevron />
    </>
  );
}

function PickerControl({
  label,
  title,
  value,
  options,
  onChange,
  variant = "chip",
  presentation = "auto",
  noneLabel,
  searchable = false,
  placeholder,
  groupId,
  disabled = false,
  className,
  ...triggerProps
}: PickerProps) {
  const fallbackGroupId = React.useId();
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const shouldRestoreFocus = React.useRef(false);
  const [open, setOpen] = React.useState(false);
  const { onClick, ...restTriggerProps } = triggerProps;

  React.useEffect(() => {
    if (open) {
      shouldRestoreFocus.current = true;
      return;
    }
    if (!shouldRestoreFocus.current) return;
    shouldRestoreFocus.current = false;
    triggerRef.current?.focus();
  }, [open]);

  const selected = options.find((option) => option.value === value);
  const displayValue = displayLabel({ selected, value, noneLabel, placeholder });
  const mode = pickerMode(presentation, searchable, options.length, noneLabel !== undefined);
  const search = mode === "search";
  const itemCount = options.length + (noneLabel === undefined ? 0 : 1);
  const detent = search || itemCount > 6 ? "large" : "medium";

  return (
    <>
      <button
        {...restTriggerProps}
        ref={triggerRef}
        type="button"
        data-slot="picker-trigger"
        data-variant={variant}
        aria-label={triggerName(label, displayValue)}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) setOpen(true);
        }}
        className={cn(variant === "row" ? ROW_TRIGGER_CLASS : CHIP_TRIGGER_CLASS, className)}
      >
        <PickerTriggerContent label={label} displayValue={displayValue} variant={variant} />
      </button>
      {open ? (
        <MobileSheet
          open
          onOpenChange={setOpen}
          title={title ?? label}
          detent={detent}
          className={SHEET_CLASS}
        >
          <PickerCardSheetBody
            label={label}
            value={value}
            options={options}
            search={search}
            groupId={groupId ?? fallbackGroupId}
            noneLabel={noneLabel}
            onSelect={(next) => {
              setOpen(false);
              onChange(next);
            }}
          />
        </MobileSheet>
      ) : null}
    </>
  );
}

export function Picker(props: PickerProps) {
  const {
    label,
    value,
    options,
    variant = "chip",
    presentation = "auto",
    noneLabel,
    searchable = false,
    placeholder,
    disabled = false,
    className,
  } = props;
  const selected = options.find((option) => option.value === value);
  const displayValue = displayLabel({ selected, value, noneLabel, placeholder });
  const mode = pickerMode(presentation, searchable, options.length, noneLabel !== undefined);

  if (mode === "static") {
    return (
      <PickerStatic
        label={label}
        value={staticValue(displayValue)}
        variant={variant}
        {...(className === undefined ? {} : { className })}
      />
    );
  }

  return <PickerControl key={disabled ? "disabled" : "enabled"} {...props} />;
}
