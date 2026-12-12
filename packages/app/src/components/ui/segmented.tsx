"use client";

import * as React from "react";
import { cn } from "cn";
import { useLightRef } from "@/lib/light/use-light-ref";
import { puckBox } from "@/lib/motion/puck";
import { observeResize } from "@/lib/resize-observer";

import { surfaceAttrs } from "@/components/surface/surface-attrs";

const WELL_SURFACE = surfaceAttrs({ role: "well" });
const CONTROL_SURFACE = surfaceAttrs({ role: "control" });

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

function Segmented<T extends string>({
  options,
  value,
  onValueChange,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  sizing = "intrinsic",
  disabled = false,
  className,
}: SegmentedProps<T>) {
  const name = React.useId();
  const isFill = sizing === "fill";
  const wellRef = useLightRef();
  const cellRef = useLightRef();
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const indicatorRef = React.useRef<HTMLSpanElement | null>(null);
  const isClient = React.useSyncExternalStore(subscribeClient, readClient, readServer);
  const groupRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      rootRef.current = node;
      wellRef(node);
    },
    [wellRef],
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
  const optionByValue = React.useMemo(
    () => new Map<string, SegmentedOption<T>>(options.map((option) => [option.value, option])),
    [options],
  );
  const handleChange = React.useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const option = optionByValue.get(event.currentTarget.value);
      if (option === undefined || option.value === value) return;
      onValueChange(option.value);
    },
    [onValueChange, optionByValue, value],
  );

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      aria-disabled={disabled || undefined}
      data-slot="segmented"
      data-sizing={sizing}
      data-shape="capsule"
      {...WELL_SURFACE}
      ref={groupRef}
      className={cn(
        "relative inline-flex h-control min-w-0 max-w-full items-center type-control text-muted-foreground",
        isFill ? "w-full" : "w-fit",
        className,
      )}
    >
      {isClient && (
        <span
          ref={indicatorRef}
          data-slot="segmented-indicator"
          aria-hidden="true"
          className="segmented-indicator"
        />
      )}
      {options.map((option) => {
        const isDisabled = disabled || option.disabled === true;
        const isSelected = value === option.value;

        return (
          <label
            key={option.value}
            data-segmented-value={option.value}
            data-active={isSelected || undefined}
            {...CONTROL_SURFACE}
            ref={cellRef}
            className={cn(
              "motion-control hit-area relative inline-flex h-full min-w-0 cursor-pointer items-center justify-center gap-(--control-gap) px-(--control-px) font-medium select-none",
              isFill ? "flex-1" : "flex-none",
              "focus-has",
              isDisabled ? "pointer-events-none opacity-(--state-disabled-opacity)" : undefined,
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={option.value}
              checked={isSelected}
              disabled={isDisabled}
              onChange={handleChange}
            />
            <span className="min-w-0 truncate">{option.label}</span>
          </label>
        );
      })}
    </div>
  );
}

export { Segmented, type SegmentedOption };
