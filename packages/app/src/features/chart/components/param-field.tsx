import { useCallback, useId } from "react";
import type { IndicatorParamDefinition } from "@0xsignal/shared";
import { Plus, Minus } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseParamInput } from "../utils/indicator-param-utils";

interface IndicatorParamFieldProps {
  definition: IndicatorParamDefinition;
  value: string;
  onValueChange: (next: string) => void;
  variant?: "default" | "sheet";
}

const formatValue = (value: number, step: number): string => {
  if (Number.isInteger(step)) {
    return `${Math.round(value)}`;
  }
  const decimals = step.toString().includes(".") ? step.toString().split(".")[1].length : 2;
  return value.toFixed(Math.min(decimals, 4)).replace(/0+$/, "").replace(/\.$/, "");
};

export function IndicatorParamField({
  definition,
  value,
  onValueChange,
  variant = "default",
}: IndicatorParamFieldProps) {
  const numeric = parseParamInput(value);
  const inputId = useId();
  const isSheet = variant === "sheet";

  const adjust = useCallback(
    (direction: -1 | 1) => {
      const base = numeric ?? (direction > 0 ? definition.min : definition.max);
      const next = base + definition.step * direction;
      const clamped = Math.min(definition.max, Math.max(definition.min, next));
      const output = definition.control === "int" ? Math.round(clamped) : clamped;
      onValueChange(formatValue(output, definition.step));
    },
    [definition, numeric, onValueChange],
  );

  return (
    <div className={cn("group/param flex flex-col", isSheet ? "gap-[8px]" : "gap-field")}>
      <div className="flex items-baseline justify-between gap-field">
        <label
          htmlFor={inputId}
          className={cn(
            "font-medium text-foreground leading-none",
            isSheet ? "text-[0.8125rem]" : "type-control",
          )}
        >
          {definition.label}
        </label>
        <span
          className={cn(
            "shrink-0 tabular-nums leading-none",
            isSheet ? "text-[0.75rem] text-muted-foreground" : "type-data text-muted-foreground",
          )}
        >
          {definition.min} – {definition.max}
        </span>
      </div>

      <div
        className={cn(
          "flex w-full items-center bg-(--well-fill) focus-within",
          isSheet
            ? "h-10 rounded-control"
            : "rounded-(--r-inner) [--r-outer:var(--radius-control)] [--inset:0px] [--r-inner:max(calc(var(--r-outer)_-_var(--inset)),0px)]",
        )}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => {
            adjust(-1);
          }}
          disabled={numeric !== null && numeric <= definition.min}
          aria-label={`Decrease ${definition.label}`}
          className={cn(
            "shrink-0",
            isSheet
              ? "rounded-l-[var(--radius-control)] rounded-r-none"
              : "after:hidden rounded-l-(--r-inner) rounded-r-none hover:bg-(--control-hover-bg) focus-delegated",
          )}
        >
          <Minus className="size-icon-sm opacity-50" aria-hidden="true" />
        </Button>

        <Input
          bare={isSheet}
          id={inputId}
          type="number"
          inputMode="decimal"
          min={definition.min}
          max={definition.max}
          step={definition.step}
          value={value}
          onChange={(e) => {
            onValueChange(e.target.value);
          }}
          className={
            isSheet
              ? "mx-auto h-10 w-14 rounded-none border-0 px-0 text-center text-[1.0625rem] font-semibold text-foreground tabular-nums focus-delegated"
              : "flex-1 rounded-none border-0 px-1 py-0 text-center type-body font-semibold text-foreground tabular-nums dark:bg-transparent focus-delegated"
          }
        />

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => {
            adjust(1);
          }}
          disabled={numeric !== null && numeric >= definition.max}
          aria-label={`Increase ${definition.label}`}
          className={cn(
            "shrink-0",
            isSheet
              ? "rounded-l-none rounded-r-[var(--radius-control)]"
              : "after:hidden rounded-l-none rounded-r-(--r-inner) hover:bg-(--control-hover-bg) focus-delegated",
          )}
        >
          <Plus className="size-icon-sm opacity-50" aria-hidden="true" />
        </Button>
      </div>

      {definition.description !== undefined && definition.description !== "" && (
        <p
          className={cn(
            "text-muted-foreground",
            isSheet ? "-mt-[4px] text-[0.75rem] leading-[1.35]" : "type-data leading-tight",
          )}
        >
          {definition.description}
        </p>
      )}
    </div>
  );
}
