import { useId, useState, type ReactNode } from "react";

import { Surface } from "@/components/surface/surface";
import { Segmented, type SegmentedOption } from "@/components/ui/segmented";
import { Slider } from "@/components/ui/slider";

interface SettingsGroupProps {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}

export function SettingsGroup({ id, title, description, children }: SettingsGroupProps) {
  return (
    <section
      data-slot="settings-group"
      data-settings-group={id}
      className="flex min-w-0 flex-col gap-stack"
    >
      <div className="flex min-w-0 flex-col gap-field">
        <h3 className="type-title font-semibold text-foreground">{title}</h3>
        <p className="type-data text-muted-foreground">{description}</p>
      </div>
      <div className="flex min-w-0 flex-col gap-stack">{children}</div>
    </section>
  );
}

interface FieldRowProps {
  label: string;
  hint: string;
  hintId?: string;
  children: ReactNode;
}

function FieldRow({ label, hint, hintId, children }: FieldRowProps) {
  return (
    <div data-slot="settings-field-row" className="flex min-w-0 flex-col gap-field">
      <div className="flex min-w-0 flex-col gap-field">
        <span className="type-control font-medium text-foreground">{label}</span>
        <span id={hintId} className="type-data text-muted-foreground">
          {hint}
        </span>
      </div>
      <div className="flex w-full min-w-0 max-w-(--field-control-max)">{children}</div>
    </div>
  );
}

interface SegmentedFieldProps<T extends string> {
  label: string;
  hint: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
}

export function SegmentedField<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: SegmentedFieldProps<T>) {
  const hintId = useId();
  // Below five options a control reads better at its natural width than stretched.
  const fill = options.length > 4;

  return (
    <FieldRow label={label} hint={hint} hintId={hintId}>
      <Segmented
        aria-label={label}
        aria-describedby={hintId}
        value={value}
        options={options}
        sizing={fill ? "fill" : "intrinsic"}
        className={fill ? "w-full" : ""}
        onValueChange={onChange}
      />
    </FieldRow>
  );
}

export interface RangeSpec {
  label: string;
  hint: string;
  min: number;
  max: number;
  step?: number;
  decimals?: number;
}

interface RangeFieldProps {
  range: RangeSpec;
  value: number;
  onChange: (value: number) => void;
}

export function RangeField({ range, value, onChange }: RangeFieldProps) {
  const hintId = useId();
  const [draft, setDraft] = useState<number | null>(null);
  const shown = Math.min(range.max, draft ?? value);

  return (
    <FieldRow label={range.label} hint={range.hint} hintId={hintId}>
      <div className="flex w-full min-w-0 items-center gap-field">
        <Slider
          className="min-w-0 grow max-w-(--slider-track-max)"
          aria-label={range.label}
          aria-describedby={hintId}
          value={[shown]}
          min={range.min}
          max={range.max}
          step={range.step ?? 0.01}
          onValueChange={(next) => {
            const nextValue = typeof next === "number" ? next : (next[0] ?? shown);
            if (nextValue === shown) return;
            setDraft(nextValue);
            onChange(nextValue);
          }}
          onValueCommitted={() => {
            setDraft(null);
          }}
        />
        <Surface
          as="span"
          surfaceRole="well"
          radius="chip"
          className="w-14 shrink-0 py-0.5 text-center type-data tabular-nums text-muted-foreground"
        >
          {shown.toFixed(range.decimals ?? 2)}
        </Surface>
      </div>
    </FieldRow>
  );
}
