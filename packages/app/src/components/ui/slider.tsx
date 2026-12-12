import { Slider as SliderPrimitive, type SliderRootChangeEventReason } from "@base-ui/react/slider";
import { cn } from "cn";

const USER_CHANGE_REASONS: ReadonlySet<SliderRootChangeEventReason> = new Set([
  "drag",
  "keyboard",
  "input-change",
  "track-press",
]);

/** Edge-aligned thumbs stay hidden until Base UI measures layout; zero-layout hosts never measure. */
function prepareThumbInput(input: HTMLInputElement | null): void {
  if (input === null) return;
  input.classList.add("hit-area");
  if (input.style.visibility !== "visible") {
    input.style.visibility = "visible";
  }
}

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  onValueChange,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: SliderPrimitive.Root.Props) {
  // Group-scoped queries name the root; `role=slider` is what assistive tech focuses,
  // so the thumb input carries the same name.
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
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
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
            className="bg-brand-fill shadow-(--state-fill-rim) select-none data-horizontal:h-full data-vertical:w-full"
          />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          data-slot="slider-thumb"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          inputRef={prepareThumbInput}
          className="motion-control hit-area relative block size-icon shrink-0 rounded-full bg-primary shadow-(--material-chrome-edge) select-none focus-has disabled:pointer-events-none"
        />
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}

export { Slider };
