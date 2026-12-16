import { memo } from "react";
import { cn } from "cn";
import { Picker } from "@/components/ui/picker";
import { ALL_INTERVALS } from "@/features/chart/utils/constants";

interface MobileChartToolbarProps {
  interval: string;
  onIntervalChange: (interval: string) => void;
  volumeVisible: boolean;
  onToggleVolume: () => void;
}

const PRESET_INTERVAL_VALUES = new Set(["15m", "1h", "4h", "1d"]);
const PRESET_INTERVAL_OPTIONS = ALL_INTERVALS.filter((option) =>
  PRESET_INTERVAL_VALUES.has(option.value),
);
const MORE_INTERVAL_OPTIONS = ALL_INTERVALS.filter(
  (option) => !PRESET_INTERVAL_VALUES.has(option.value),
);

const CHIP_CLASS =
  "hit-area motion-control inline-flex h-[2.125rem] min-w-(--hit-min) shrink-0 items-center justify-center gap-0.5 rounded-chip px-1 type-control font-medium tabular-nums select-none active:bg-(--state-hover-fill)";

function chipClass(active: boolean): string {
  return cn(
    CHIP_CLASS,
    active ? "bg-(--selected-fill) text-foreground" : "text-muted-foreground hover:text-foreground",
  );
}

const MORE_TRIGGER_CLASS =
  "hit-area h-[2.125rem] min-w-(--hit-min) shrink-0 justify-center rounded-chip px-1 type-control font-medium tabular-nums";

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
          <Picker
            label="More intervals"
            value={isPreset ? "" : interval}
            options={MORE_INTERVAL_OPTIONS}
            onChange={onIntervalChange}
            presentation="choice"
            placeholder="More"
            className={cn(
              MORE_TRIGGER_CLASS,
              isPreset
                ? "bg-transparent text-muted-foreground hover:text-foreground"
                : "bg-(--selected-fill) text-foreground",
            )}
          />
        </fieldset>

        <ChartPresentationControls volumeVisible={volumeVisible} onToggleVolume={onToggleVolume} />
      </div>
    </div>
  );
});
