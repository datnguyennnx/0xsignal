"use client";

import * as React from "react";
import { cn } from "cn";
import { useLightRef } from "@/lib/light/use-light-ref";
import { puckBox } from "@/lib/motion/puck";
import { observeResize } from "@/lib/resize-observer";

import { surfaceAttrs } from "@/components/surface/surface-attrs";

const TRACK_SURFACE = surfaceAttrs({ role: "well" });
const CELL_SURFACE = surfaceAttrs({ role: "control" });
const INDICATOR_SURFACE = surfaceAttrs({ role: "control" });

const subscribeClient = (): (() => void) => () => {};
const readClient = (): boolean => true;
const readServer = (): boolean => false;

type SegmentedOption<T extends string> = {
  value: T;
  label: React.ReactNode;
  disabled?: boolean;
};

type SegmentedProps<T extends string> = {
  options: readonly SegmentedOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  "aria-label": string;
  "aria-describedby"?: string;
  /** `intrinsic` tracks content width; `fill` shares equal columns. */
  sizing?: "intrinsic" | "fill";
  disabled?: boolean;
  className?: string;
};

interface SegmentedCellProps {
  readonly name: string;
  readonly value: string;
  readonly label: React.ReactNode;
  readonly isSelected: boolean;
  readonly disabled: boolean;
  readonly fill: boolean;
  readonly cellRef: React.Ref<HTMLLabelElement>;
  readonly onSelect: (value: string) => void;
}

function SegmentedCellInner({
  name,
  value,
  label,
  isSelected,
  disabled,
  fill,
  cellRef,
  onSelect,
}: SegmentedCellProps) {
  return (
    <label
      data-segmented-value={value}
      data-active={isSelected || undefined}
      {...CELL_SURFACE}
      ref={cellRef}
      className={cn(
        "motion-control hit-area relative inline-flex h-full min-w-0 cursor-pointer items-center justify-center gap-(--control-gap) bg-transparent bg-none px-(--control-px) font-medium shadow-none select-none data-active:text-(--state-selected-ink)",
        fill ? "flex-1" : "flex-none",
        "focus-has",
        disabled ? "pointer-events-none opacity-(--state-disabled-opacity)" : undefined,
      )}
    >
      <input
        type="radio"
        className="sr-only"
        name={name}
        value={value}
        checked={isSelected}
        disabled={disabled}
        onChange={() => {
          onSelect(value);
        }}
      />
      <span className="min-w-0 truncate">{label}</span>
    </label>
  );
}

const SegmentedCell = React.memo(SegmentedCellInner);

function findOptionValue<T extends string>(
  options: readonly SegmentedOption<T>[],
  value: string,
): T | undefined {
  return options.find((option) => option.value === value)?.value;
}

function SegmentedView({
  options,
  value,
  onValueChange,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  sizing = "intrinsic",
  disabled = false,
  className,
}: SegmentedProps<string>) {
  const name = React.useId();
  const isFill = sizing === "fill";
  const trackRef = useLightRef();
  const cellRef = useLightRef();
  const indicatorLightRef = useLightRef();
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const indicatorRef = React.useRef<HTMLSpanElement | null>(null);
  const optionsRef = React.useRef(options);
  const valueRef = React.useRef(value);
  const onValueChangeRef = React.useRef(onValueChange);
  const isClient = React.useSyncExternalStore(subscribeClient, readClient, readServer);

  React.useLayoutEffect(() => {
    optionsRef.current = options;
    valueRef.current = value;
    onValueChangeRef.current = onValueChange;
  });

  const groupRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      rootRef.current = node;
      trackRef(node);
    },
    [trackRef],
  );
  const indicatorAttachRef = React.useCallback(
    (node: HTMLSpanElement | null) => {
      indicatorRef.current = node;
      return indicatorLightRef(node);
    },
    [indicatorLightRef],
  );

  React.useLayoutEffect(() => {
    const group = rootRef.current;
    if (!isClient || group === null) return () => {};

    const sync = (): void => {
      const indicator = indicatorRef.current;
      if (indicator === null) return;

      const cells = Array.from(group.querySelectorAll<HTMLElement>("[data-segmented-value]"));
      const index = options.findIndex((option) => option.value === value);
      const active = index === -1 ? undefined : cells[index];

      if (active === undefined) {
        indicator.hidden = true;
        return;
      }

      indicator.hidden = false;
      const track = group.getBoundingClientRect();
      const cell = active.getBoundingClientRect();
      const box = puckBox(cell.left, cell.width, track.left, track.width);
      indicator.style.setProperty("--puck-x", String(box.x));
      indicator.style.setProperty("--puck-w", String(box.width));
    };

    sync();
    return observeResize(group, sync);
  }, [isClient, options, value]);
  const handleSelect = React.useCallback((next: string) => {
    const optionValue = findOptionValue(optionsRef.current, next);
    if (optionValue === undefined || optionValue === valueRef.current) return;
    onValueChangeRef.current(optionValue);
  }, []);

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      aria-disabled={disabled || undefined}
      data-slot="segmented"
      data-sizing={sizing}
      data-shape="capsule"
      {...TRACK_SURFACE}
      ref={groupRef}
      className={cn(
        "relative inline-flex h-control min-w-0 max-w-full items-center type-control text-muted-foreground",
        "bg-(--segmented-track-fill)",
        isFill ? "w-full" : "w-fit",
        className,
      )}
    >
      {isClient && (
        <span
          ref={indicatorAttachRef}
          data-slot="segmented-indicator"
          aria-hidden="true"
          {...INDICATOR_SURFACE}
          className="segmented-indicator"
        />
      )}
      {options.map((option) => (
        <SegmentedCell
          key={option.value}
          name={name}
          value={option.value}
          label={option.label}
          isSelected={value === option.value}
          disabled={disabled || option.disabled === true}
          fill={isFill}
          cellRef={cellRef}
          onSelect={handleSelect}
        />
      ))}
    </div>
  );
}

const SegmentedMemo = React.memo(SegmentedView);

function Segmented<T extends string>({
  options,
  value,
  onValueChange,
  ...rest
}: SegmentedProps<T>) {
  const optionsRef = React.useRef(options);
  const onValueChangeRef = React.useRef(onValueChange);
  React.useLayoutEffect(() => {
    optionsRef.current = options;
    onValueChangeRef.current = onValueChange;
  });
  const handleValueChange = React.useCallback((next: string) => {
    const optionValue = findOptionValue(optionsRef.current, next);
    if (optionValue !== undefined) onValueChangeRef.current(optionValue);
  }, []);

  return (
    <SegmentedMemo {...rest} options={options} value={value} onValueChange={handleValueChange} />
  );
}

export { Segmented, type SegmentedOption };
