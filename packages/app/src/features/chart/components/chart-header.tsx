import { memo } from "react";
import { cn } from "cn";
import { Segmented, type SegmentedOption } from "@/components/ui/segmented";
import { DEFAULT_INTERVALS, ALL_INTERVALS } from "../utils/constants";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

interface ChartHeaderProps {
  interval: string;
  onIntervalChange: (interval: string) => void;
  children?: React.ReactNode;
}

const INTERVAL_OPTIONS: readonly SegmentedOption<string>[] = DEFAULT_INTERVALS.map((int) => ({
  value: int.value,
  label: int.label,
}));

const NON_DEFAULT_INTERVALS = ALL_INTERVALS.filter(
  (int) => !DEFAULT_INTERVALS.some((d) => d.value === int.value),
);

export const ChartHeader = memo(function ChartHeader({
  interval,
  onIntervalChange,
  children,
}: ChartHeaderProps) {
  const isDefaultInterval = DEFAULT_INTERVALS.some((int) => int.value === interval);

  function handleIntervalChange(newInterval: string) {
    if (newInterval !== interval) {
      onIntervalChange(newInterval);
    }
  }

  return (
    <div className="row-groups justify-between overflow-x-auto scrollbar-none py-0.5 -my-0.5">
      <div className="inline-flex min-w-0 shrink-0 items-center gap-(--seg-inset)">
        <Segmented
          aria-label="Chart interval"
          options={INTERVAL_OPTIONS}
          value={interval}
          onValueChange={handleIntervalChange}
          className="tabular-nums tracking-(--tracking-body)"
        />
        {NON_DEFAULT_INTERVALS.length > 0 && (
          <NativeSelect
            aria-label="More intervals"
            value={isDefaultInterval ? "" : interval}
            onChange={(e) => {
              if (e.target.value) handleIntervalChange(e.target.value);
            }}
            wrapperClassName="h-control shrink-0"
            className={cn(
              "cursor-pointer border-0 bg-none pe-[calc(var(--control-px)+var(--icon)+0.25rem)] shadow-none transition-colors",
              isDefaultInterval
                ? "bg-transparent text-muted-foreground hover:bg-(--control-hover-bg) hover:text-foreground"
                : "bg-(--control-active-bg) text-foreground shadow-(--selected-shadow)",
            )}
          >
            <NativeSelectOption value="" disabled>
              More
            </NativeSelectOption>
            {NON_DEFAULT_INTERVALS.map((int) => (
              <NativeSelectOption key={int.value} value={int.value}>
                {int.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </div>
      <div className="row-actions">{children}</div>
    </div>
  );
});
