import { useId } from "react";
import { Check } from "lucide-react";
import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { SELECTED_SURFACE_CLASS } from "@/lib/state-classes";
import { cn } from "cn";

const CARD_SURFACE = surfaceAttrs({ role: "control" });

const CARD_CLASS = "w-full rounded-control px-3 py-2 text-left";

const MODE_CONFIG = {
  isolated: {
    title: "Isolated",
    description:
      "Isolated margin is used for isolated positions. Your position's margin is not shared with other positions. You can manage your isolated positions by adjusting the isolated margin.",
  },
  cross: {
    title: "Cross",
    description:
      "All cross positions share the same cross margin. The cross margin is used to prevent liquidation. If a position is liquidated, the cross margin is distributed among your other cross positions.",
  },
} as const;

type MarginMode = "cross" | "isolated";

const MODES = ["isolated", "cross"] as const;

interface MarginModeOptionsProps {
  mode: MarginMode;
  onModeChange: (mode: MarginMode) => void;
}

export function MarginModeOptions({ mode, onModeChange }: MarginModeOptionsProps) {
  const selectedHintId = useId();

  return (
    <div className="flex flex-col gap-1">
      {MODES.map((value) => {
        const selected = mode === value;
        const { title, description } = MODE_CONFIG[value];
        return (
          <button
            key={value}
            type="button"
            {...CARD_SURFACE}
            aria-label={`Use ${value} margin`}
            aria-pressed={selected}
            aria-describedby={selected ? `${selectedHintId}-${value}` : undefined}
            onClick={() => {
              onModeChange(value);
            }}
            className={cn(CARD_CLASS, selected ? SELECTED_SURFACE_CLASS : "text-muted-foreground")}
          >
            <div className="flex items-start justify-between gap-stack">
              <div className="min-w-0 flex flex-col gap-field">
                <div className="flex items-center gap-field">
                  <span className="type-body font-medium">{title}</span>
                  {value === "isolated" && (
                    <span className="type-label font-normal text-muted-foreground">
                      Recommended
                    </span>
                  )}
                </div>
                <p className="type-body text-muted-foreground max-w-sm">{description}</p>
              </div>
              <span
                aria-hidden="true"
                className={cn(
                  "mt-0.5 flex size-icon shrink-0 items-center justify-center text-(--focus-color)",
                  selected ? "" : "invisible",
                )}
              >
                <Check className="size-icon" />
              </span>
            </div>
            {selected && (
              <span id={`${selectedHintId}-${value}`} className="sr-only">
                Selected
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
