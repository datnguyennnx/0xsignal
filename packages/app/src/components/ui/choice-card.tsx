import * as React from "react";
import { cn } from "cn";

export interface ChoiceCardOption {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
  readonly leading?: React.ReactNode;
  readonly disabled?: boolean;
  readonly section?: string;
}

export interface ChoiceCardProps {
  readonly label: string;
  readonly description?: string | undefined;
  readonly leading?: React.ReactNode;
  readonly selected: boolean;
  readonly disabled?: boolean | undefined;
  readonly onSelect: () => void;
  readonly className?: string | undefined;
  readonly name?: string | undefined;
  readonly value?: string | undefined;
}

export interface ChoiceCardGroupProps {
  readonly label: string;
  readonly value: string;
  readonly options: readonly ChoiceCardOption[];
  readonly noneLabel?: string | undefined;
  readonly id?: string | undefined;
  readonly onSelect: (value: string) => void;
}

const CARD_CLASS =
  "hit-area focus-has motion-control press relative flex w-full cursor-pointer items-center justify-between gap-(--choice-card-gap) rounded-(--choice-card-radius) border border-(--choice-card-border) bg-(--choice-card-bg) p-(--choice-card-pad) text-left text-foreground select-none active:bg-(--control-active-bg) has-[:disabled]:pointer-events-none has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-(--state-disabled-opacity)";

const CARD_SINGLE_LINE_CLASS = "min-h-(--choice-card-min-h-single)";
const CARD_TWO_LINE_CLASS = "min-h-(--choice-card-min-h-two)";

const CARD_SELECTED_CLASS =
  "border-(--choice-card-border-selected) bg-(--choice-card-fill-selected) outline-2 -outline-offset-2 outline-(--choice-card-border-selected)";

const CARD_LEADING_CLASS = "flex shrink-0 items-center justify-center text-muted-foreground";
const CARD_TITLE_CLASS =
  "min-w-0 truncate text-[length:var(--choice-card-title-size)] font-medium leading-(--line-height-title)";
const CARD_DESCRIPTION_CLASS =
  "min-w-0 truncate text-[length:var(--choice-card-desc-size)] leading-(--line-height-body) text-muted-foreground";

function ChoiceCard({
  label,
  description,
  leading,
  selected,
  disabled = false,
  onSelect,
  className,
  name,
  value,
}: ChoiceCardProps) {
  const fallbackName = React.useId();
  const hasDescription = description !== undefined;
  return (
    <label
      data-slot="choice-card"
      data-selected={selected ? "true" : undefined}
      className={cn(
        CARD_CLASS,
        hasDescription ? CARD_TWO_LINE_CLASS : CARD_SINGLE_LINE_CLASS,
        selected && CARD_SELECTED_CLASS,
        className,
      )}
    >
      <input
        type="radio"
        name={name ?? fallbackName}
        value={value ?? ""}
        checked={selected}
        disabled={disabled}
        onChange={() => {
          if (!disabled) onSelect();
        }}
        className="sr-only"
      />
      <span className="flex min-w-0 flex-1 items-center gap-(--choice-card-gap)">
        {leading !== undefined && (
          <span aria-hidden="true" data-slot="choice-card-leading" className={CARD_LEADING_CLASS}>
            {leading}
          </span>
        )}
        <span className="flex min-w-0 flex-col">
          <span data-slot="choice-card-title" className={CARD_TITLE_CLASS}>
            {label}
          </span>
          {hasDescription && (
            <span data-slot="choice-card-description" className={CARD_DESCRIPTION_CLASS}>
              {description}
            </span>
          )}
        </span>
      </span>
    </label>
  );
}

interface CardSection {
  readonly key: string;
  readonly label: string | undefined;
  readonly options: ChoiceCardOption[];
}

function cardSections(
  options: readonly ChoiceCardOption[],
  noneLabel: string | undefined,
): readonly CardSection[] {
  const sections: CardSection[] = [];
  if (noneLabel !== undefined) {
    sections.push({
      key: "choice-none",
      label: undefined,
      options: [{ value: "", label: noneLabel }],
    });
  }
  for (const option of options) {
    const last = sections.at(-1);
    if (last !== undefined && last.label === option.section) {
      last.options.push(option);
      continue;
    }
    sections.push({
      key: `choice-section:${option.section ?? ""}:${option.value}`,
      label: option.section,
      options: [option],
    });
  }
  return sections;
}

function ChoiceCardGroup({ label, value, options, noneLabel, id, onSelect }: ChoiceCardGroupProps) {
  const baseId = React.useId();
  const sections = cardSections(options, noneLabel);

  const renderCard = (option: ChoiceCardOption) => (
    <ChoiceCard
      key={option.value}
      name={`${baseId}-option`}
      value={option.value}
      label={option.label}
      {...(option.description === undefined ? {} : { description: option.description })}
      {...(option.leading === undefined ? {} : { leading: option.leading })}
      selected={option.value === value}
      {...(option.disabled === undefined ? {} : { disabled: option.disabled })}
      onSelect={() => {
        onSelect(option.value);
      }}
    />
  );

  return (
    <div
      id={id}
      role="radiogroup"
      aria-label={label}
      data-slot="choice-card-group"
      className="flex flex-col gap-(--choice-card-gap)"
    >
      {sections.map((section, index) => {
        if (section.label === undefined) {
          return (
            <React.Fragment key={section.key}>{section.options.map(renderCard)}</React.Fragment>
          );
        }
        const headingId = `${baseId}-section-${index}`;
        return (
          <fieldset
            key={section.key}
            aria-labelledby={headingId}
            data-slot="choice-card-section"
            className="m-0 flex min-w-0 flex-col gap-(--choice-card-gap) border-0 p-0"
          >
            <legend
              id={headingId}
              data-slot="choice-card-section-label"
              className="m-0 block w-full px-1 py-0 text-[length:var(--text-label)] font-semibold text-muted-foreground"
            >
              {section.label}
            </legend>
            {section.options.map(renderCard)}
          </fieldset>
        );
      })}
    </div>
  );
}

export { ChoiceCard, ChoiceCardGroup };
