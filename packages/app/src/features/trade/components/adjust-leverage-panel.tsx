import type { ChangeEvent } from "react";
import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Surface } from "@/components/surface/surface";
import { AlertNote } from "@/components/ui/alert";
import { cn } from "cn";
import { AlertTriangleIcon } from "lucide-react";

interface AdjustLeveragePanelProps {
  leverage: number;
  maxLeverage: number;
  isDecreasingLeverage: boolean;
  onSliderCommit: (value: number | readonly number[]) => void;
  onInputChange: (e: ChangeEvent<HTMLInputElement>) => void;
}

const TICK_FRACTIONS = [0.25, 0.5, 0.75] as const;

/** Linear marks only: every label maps to the same value-to-position rule as the slider. */
function leverageTicks(maxLeverage: number): number[] {
  const quarters = TICK_FRACTIONS.map((fraction) =>
    Math.min(maxLeverage, Math.max(1, Math.round(maxLeverage * fraction))),
  );
  return [...new Set([1, ...quarters, maxLeverage])];
}

export function AdjustLeveragePanel({
  leverage,
  maxLeverage,
  isDecreasingLeverage,
  onSliderCommit,
  onInputChange,
}: AdjustLeveragePanelProps) {
  const leverageId = useId();
  const ticks = leverageTicks(maxLeverage);

  return (
    <div data-slot="leverage-panel" className="flex min-h-0 flex-col gap-stack">
      <Surface
        data-slot="leverage-field"
        surfaceRole="control"
        shape="rect"
        radius="control"
        className="flex flex-col gap-field px-(--control-px) py-(--field-gap)"
      >
        <div
          data-slot="leverage-label-row"
          className="flex h-control items-center justify-between gap-inline"
        >
          <Label htmlFor={leverageId} className="type-data font-normal text-muted-foreground">
            Leverage
          </Label>
          <div className="flex items-baseline">
            <Input
              id={leverageId}
              type="number"
              min={1}
              max={maxLeverage}
              value={leverage}
              onChange={onInputChange}
              className="w-14 px-0 text-right tabular-nums text-foreground [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span className="type-title font-semibold tabular-nums text-foreground">x</span>
          </div>
        </div>

        <Slider
          value={[leverage]}
          onValueChange={onSliderCommit}
          min={1}
          max={maxLeverage}
          step={1}
          aria-label="Leverage"
          className="transition-opacity duration-(--dur-base)"
        />

        <div
          data-slot="leverage-ticks"
          className="relative min-h-[1lh] type-label text-muted-foreground"
        >
          {ticks.map((tick, index) => {
            const isFirst = index === 0;
            const isLast = index === ticks.length - 1 && !isFirst;
            const pct = maxLeverage > 1 ? ((tick - 1) / (maxLeverage - 1)) * 100 : 0;
            return (
              <span
                key={tick}
                className={cn(
                  "absolute tabular-nums",
                  isFirst && "left-0",
                  isLast && "right-0",
                  !isFirst && !isLast && "-translate-x-1/2",
                )}
                style={!isFirst && !isLast ? { left: `${pct}%` } : undefined}
              >
                {tick}x
              </span>
            );
          })}
        </div>

        <p data-slot="leverage-hint" className="type-label text-muted-foreground">
          Max position size decreases the higher your leverage.
        </p>
      </Surface>

      <AlertNote data-slot="leverage-risk">
        <AlertTriangleIcon
          aria-hidden="true"
          className="size-(--icon-sm) shrink-0 translate-y-0.5"
        />
        <span>
          {isDecreasingLeverage
            ? "Decreasing leverage needs more available margin."
            : "Higher leverage increases the risk of liquidation."}
        </span>
      </AlertNote>
    </div>
  );
}
