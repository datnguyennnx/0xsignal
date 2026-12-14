import { memo } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "cn";
import { NativeSelectOption } from "@/components/ui/native-select";
import { ALL_INTERVALS } from "@/features/chart/utils/constants";

interface MobileChartToolbarProps {
  interval: string;
  onIntervalChange: (interval: string) => void;
  volumeVisible: boolean;
  onToggleVolume: () => void;
}

interface IntervalOption {
  value: string;
  label: string;
}

const PRESET_INTERVAL_VALUES = new Set(["15m", "1h", "4h", "1d"]);
const PRESET_INTERVAL_OPTIONS = ALL_INTERVALS.filter((option) =>
  PRESET_INTERVAL_VALUES.has(option.value),
);
const MORE_INTERVAL_OPTIONS = ALL_INTERVALS.filter(
  (option) => !PRESET_INTERVAL_VALUES.has(option.value),
);
const INTERVAL_LABELS = new Map<string, string>(
  ALL_INTERVALS.map((option) => [option.value, option.label]),
);

const CHIP_CLASS =
  "hit-area motion-control inline-flex h-[2.125rem] min-w-(--hit-min) shrink-0 items-center justify-center gap-0.5 rounded-chip px-1 type-control font-medium tabular-nums select-none active:bg-(--state-hover-fill)";

function chipClass(active: boolean): string {
  return cn(
    CHIP_CLASS,
    active ? "bg-(--selected-fill) text-foreground" : "text-muted-foreground hover:text-foreground",
  );
}

interface FlatIntervalSelectProps {
  ariaLabel: string;
  value: string;
  label: string;
  options: readonly IntervalOption[];
  placeholderLabel?: string | undefined;
  onChange: (interval: string) => void;
}

function FlatIntervalSelect({
  ariaLabel,
  value,
  label,
  options,
  placeholderLabel,
  onChange,
}: FlatIntervalSelectProps) {
  return (
    <div className="relative inline-flex h-[2.125rem] shrink-0 items-center">
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="absolute inset-x-0 top-1/2 h-(--hit-min) min-h-[2.125rem] w-full -translate-y-1/2 cursor-pointer appearance-none bg-transparent text-transparent"
      >
        {placeholderLabel === undefined ? null : (
          <NativeSelectOption value="" disabled>
            {placeholderLabel}
          </NativeSelectOption>
        )}
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </select>
      <span
        aria-hidden="true"
        className="pointer-events-none inline-flex h-[2.125rem] items-center gap-0.5 px-1 type-control font-semibold text-foreground tabular-nums"
      >
        {label}
        <ChevronDown className="size-icon-sm text-muted-foreground" />
      </span>
    </div>
  );
}

interface ChartPresentationControlsProps {
  volumeVisible: boolean;
  onToggleVolume: () => void;
}

function ChartPresentationControls({
  volumeVisible,
  onToggleVolume,
}: ChartPresentationControlsProps) {
  return (
    <fieldset
      aria-label="Chart display"
      data-chart-presentation-controls
      className="ms-1 flex shrink-0 items-center gap-0.5"
    >
      <button
        type="button"
        aria-label="Volume"
        aria-pressed={volumeVisible}
        onClick={onToggleVolume}
        className={chipClass(volumeVisible)}
      >
        VOL
      </button>
    </fieldset>
  );
}

// The root card and the chart view render this one toolbar: a preset row plus More and VOL.
export const MobileChartToolbar = memo(function MobileChartToolbar({
  interval,
  onIntervalChange,
  volumeVisible,
  onToggleVolume,
}: MobileChartToolbarProps) {
  const intervalLabel = INTERVAL_LABELS.get(interval) ?? interval;
  const isPreset = PRESET_INTERVAL_VALUES.has(interval);

  return (
    <div data-mobile-chart-toolbar className="flex w-full min-w-0 shrink-0 flex-col">
      <div className="flex min-h-(--hit-min) min-w-0 flex-wrap items-center gap-x-0.5 gap-y-2 px-1">
        <fieldset aria-label="Chart interval" className="flex items-center gap-0.5">
          {PRESET_INTERVAL_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={interval === option.value}
              onClick={() => {
                onIntervalChange(option.value);
              }}
              className={chipClass(interval === option.value)}
            >
              {option.label}
            </button>
          ))}
          <FlatIntervalSelect
            ariaLabel="More intervals"
            value={isPreset ? "" : interval}
            label={isPreset ? "More" : intervalLabel}
            options={MORE_INTERVAL_OPTIONS}
            placeholderLabel="More"
            onChange={onIntervalChange}
          />
        </fieldset>

        <ChartPresentationControls volumeVisible={volumeVisible} onToggleVolume={onToggleVolume} />
      </div>
    </div>
  );
});
