import { Slider as SliderPrimitive, type SliderRootChangeEventReason } from "@base-ui/react/slider";
import { cn } from "cn";

const USER_CHANGE_REASONS: ReadonlySet<SliderRootChangeEventReason> = new Set([
  "drag",
  "keyboard",
  "input-change",
  "track-press",
]);

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  onValueChange,
  ...props
}: SliderPrimitive.Root.Props) {
  return (
    <SliderPrimitive.Root
      className={cn("data-horizontal:w-full data-vertical:h-full", className)}
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      thumbAlignment="edge"
      onValueChange={
        onValueChange === undefined
          ? undefined
          : (next, details) => {
              if (!USER_CHANGE_REASONS.has(details.reason)) return;
              onValueChange(next, details);
            }
      }
      {...props}
    >
      <SliderPrimitive.Control
        data-base-ui-slider-control=""
        className="relative flex w-full touch-none items-center select-none data-disabled:opacity-(--state-disabled-opacity) data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col"
      >
        <SliderPrimitive.Track
          data-slot="slider-track"
          className="relative grow overflow-hidden rounded-full bg-(--well-fill) shadow-(--well-shadow) select-none data-horizontal:h-1 data-horizontal:w-full data-vertical:h-full data-vertical:w-1"
        >
          <SliderPrimitive.Indicator
            data-slot="slider-range"
            className="bg-brand shadow-(--state-fill-rim) select-none data-horizontal:h-full data-vertical:w-full"
          />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          data-slot="slider-thumb"
          className="motion-control relative block size-icon shrink-0 rounded-full bg-primary shadow-(--material-chrome-edge) select-none after:absolute after:-inset-3 focus-has disabled:pointer-events-none"
        />
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}

export { Slider };
