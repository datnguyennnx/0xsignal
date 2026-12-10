import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Segmented } from "@/components/ui/segmented";
import { formatOrderSize } from "@/core/utils/formatters";

import {
  QUICK_DIRECTION_OPTIONS,
  QUICK_STEP_PERCENTS,
  type Operator,
  type RepeatMode,
} from "../lib/rule-build";

import { PreviewLine } from "./preview-line";

interface AlertPriceInputProps {
  id?: string | undefined;
  ariaLabel?: string | undefined;
  value: string;
  pxDecimals: number;
  onValueChange: (value: string) => void;
}

export function AlertPriceInput({
  id,
  ariaLabel,
  value,
  pxDecimals,
  onValueChange,
}: AlertPriceInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const numeric = Number(value);
  const display =
    value.trim() === "" || !Number.isFinite(numeric) ? value : formatOrderSize(numeric, pxDecimals);

  return (
    <Input
      id={id}
      aria-label={ariaLabel}
      inputMode="decimal"
      value={draft ?? display}
      autoComplete="off"
      placeholder="100000"
      className="text-right tabular-nums"
      onChange={(event) => {
        setDraft(event.target.value);
        onValueChange(event.target.value);
      }}
      onBlur={() => {
        setDraft(null);
      }}
    />
  );
}

interface QuickAlertFieldsProps {
  value: string;
  onValueChange: (value: string) => void;
  pxDecimals: number;
  operator: Operator;
  onOperatorChange: (operator: Operator) => void;
  repeat: RepeatMode;
  onRepeatChange: (repeat: RepeatMode) => void;
  canAdjust: boolean;
  onAdjust: (percent: number) => void;
  previewCount: number | null | undefined;
}

export function QuickAlertFields({
  value,
  onValueChange,
  pxDecimals,
  operator,
  onOperatorChange,
  repeat,
  onRepeatChange,
  canAdjust,
  onAdjust,
  previewCount,
}: QuickAlertFieldsProps) {
  const priceId = useId();
  const directionSizing = QUICK_DIRECTION_OPTIONS.length > 4 ? "fill" : "intrinsic";

  return (
    <div className="flex flex-col gap-stack">
      <div className="flex flex-col gap-field">
        <Label htmlFor={priceId}>Price</Label>
        <AlertPriceInput
          id={priceId}
          value={value}
          pxDecimals={pxDecimals}
          onValueChange={onValueChange}
        />
      </div>

      <Segmented
        aria-label="Price direction"
        options={QUICK_DIRECTION_OPTIONS}
        value={operator}
        sizing={directionSizing}
        onValueChange={onOperatorChange}
      />

      <div className="grid min-w-0 grid-cols-4 gap-inline">
        {QUICK_STEP_PERCENTS.map((percent) => (
          <Button
            key={percent}
            variant="secondary"
            disabled={!canAdjust}
            className="h-control! min-w-0 tabular-nums"
            onClick={() => {
              onAdjust(percent);
            }}
          >
            {percent > 0 ? `+${percent}%` : `${percent}%`}
          </Button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-inline">
        <Checkbox
          checked={repeat === "repeat"}
          onCheckedChange={(checked) => {
            onRepeatChange(checked ? "repeat" : "once");
          }}
        >
          Repeat every 10 min
        </Checkbox>
        <PreviewLine count={previewCount} />
      </div>
    </div>
  );
}
