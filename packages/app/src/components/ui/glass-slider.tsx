import { Slider } from "./slider";

const LABEL_CLASS = "min-w-0 truncate text-[0.9375rem] font-normal text-(--content-ink)";
const VALUE_CLASS = "shrink-0 text-[0.8125rem] tabular-nums text-muted-foreground";

export interface GlassSliderProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly onChange: (value: number) => void;
  readonly format: (value: number) => string;
  readonly ariaLabel?: string | undefined;
  // Hosts own their DOM contract, so the value node keeps the host's slot name.
  readonly valueSlot?: string | undefined;
}

export function GlassSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  ariaLabel,
  valueSlot = "glass-slider-value",
}: GlassSliderProps) {
  const shown = format(value);

  return (
    <div data-slot="glass-slider" className="flex w-full min-w-0 flex-col">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <span className={LABEL_CLASS}>{label}</span>
        <span aria-hidden="true" data-slot={valueSlot} className={VALUE_CLASS}>
          {shown}
        </span>
      </div>
      <Slider
        className="py-3"
        aria-label={ariaLabel ?? label}
        aria-valuetext={shown}
        value={value}
        min={min}
        max={max}
        step={step}
        onValueChange={(next) => {
          const nextValue = typeof next === "number" ? next : (next[0] ?? value);
          if (nextValue === value) return;
          onChange(nextValue);
        }}
      />
    </div>
  );
}
