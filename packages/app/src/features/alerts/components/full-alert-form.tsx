import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MobileSelect, NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Segmented, type SegmentedOption } from "@/components/ui/segmented";
import { useFormFactor } from "@/lib/form-factor";
import { SENTENCE_PARSE_DEBOUNCE_MS } from "@/lib/timing";

import {
  EXPIRY_OPTIONS,
  REPEAT_OPTIONS,
  type ForSeconds,
  type Operator,
  type SheetFormValues,
} from "../lib/rule-build";
import { MAX_SENTENCE_LENGTH, parseRulePartial, type PartialRule } from "../lib/rule-parser";

import { PreviewLine } from "./preview-line";
import { AlertPriceInput } from "./quick-alert-fields";

const segmentSizing = <T extends string>(
  options: readonly SegmentedOption<T>[],
): "intrinsic" | "fill" => (options.length > 4 ? "fill" : "intrinsic");

const FOR_OPTIONS: readonly SegmentedOption<ForSeconds>[] = [
  { value: "0", label: "Instant" },
  { value: "60", label: "1 min" },
  { value: "300", label: "5 min" },
];

const DIRECTION_OPTIONS = [
  { value: "above", label: "above" },
  { value: "below", label: "below" },
] as const;

interface SectionProps {
  values: SheetFormValues;
  onChange: (patch: Partial<SheetFormValues>) => void;
}

function sentencePatch(partial: PartialRule): Partial<SheetFormValues> {
  const patch: Partial<SheetFormValues> = {};
  if (partial.symbol !== undefined) patch.symbol = partial.symbol;
  if (partial.operator !== undefined) patch.operator = partial.operator;
  if (partial.value !== undefined) patch.value = String(partial.value);
  return patch;
}

function PriceFields({ values, onChange, pxDecimals }: SectionProps & { pxDecimals: number }) {
  const sentenceId = useId();
  const formFactor = useFormFactor();
  const [sentence, setSentence] = useState("");
  const parseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (parseTimer.current !== null) clearTimeout(parseTimer.current);
    },
    [],
  );

  const cancelQueuedParse = () => {
    if (parseTimer.current === null) return;
    clearTimeout(parseTimer.current);
    parseTimer.current = null;
  };

  const parseSentence = (text: string) => {
    cancelQueuedParse();
    const patch = sentencePatch(parseRulePartial(text));
    if (Object.keys(patch).length > 0) onChange(patch);
  };

  const queueParse = (text: string) => {
    cancelQueuedParse();
    parseTimer.current = setTimeout(() => {
      parseTimer.current = null;
      parseSentence(text);
    }, SENTENCE_PARSE_DEBOUNCE_MS);
  };

  return (
    <div className="flex flex-col gap-stack">
      <div className="flex flex-col gap-field">
        <Label htmlFor={sentenceId}>Sentence</Label>
        <Input
          id={sentenceId}
          value={sentence}
          maxLength={MAX_SENTENCE_LENGTH}
          autoComplete="off"
          spellCheck={false}
          placeholder="or type it: BTC above 100000"
          onChange={(event) => {
            const text = event.target.value;
            setSentence(text);
            queueParse(text);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            parseSentence(event.currentTarget.value);
          }}
          onBlur={(event) => {
            parseSentence(event.currentTarget.value);
          }}
        />
      </div>

      <fieldset
        aria-label="Alert condition"
        className="grid min-w-0 grid-cols-3 gap-stack border-0 p-0"
      >
        <div className="flex min-w-0 flex-col gap-field">
          <span className="type-label text-muted-foreground">Symbol</span>
          <Input
            aria-label="Symbol"
            value={values.symbol}
            autoComplete="off"
            spellCheck={false}
            placeholder="BTC"
            className="text-center uppercase tabular-nums"
            onChange={(event) => {
              onChange({ symbol: event.target.value });
            }}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-field">
          <span className="type-label text-muted-foreground">Direction</span>
          {formFactor === "expanded" ? (
            <NativeSelect
              aria-label="Price direction"
              wrapperClassName="w-full max-w-none"
              value={values.operator}
              onChange={(event) => {
                const operator: Operator = event.target.value === "below" ? "below" : "above";
                onChange({ operator });
              }}
            >
              <NativeSelectOption value="above">above</NativeSelectOption>
              <NativeSelectOption value="below">below</NativeSelectOption>
            </NativeSelect>
          ) : (
            <MobileSelect
              label="Price direction"
              value={values.operator}
              options={DIRECTION_OPTIONS}
              onChange={(next) => {
                const operator: Operator = next === "below" ? "below" : "above";
                onChange({ operator });
              }}
              className="h-control w-full max-w-none"
            />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-field">
          <span className="type-label text-muted-foreground">Price</span>
          <AlertPriceInput
            ariaLabel="Price"
            value={values.value}
            pxDecimals={pxDecimals}
            onValueChange={(value) => {
              onChange({ value });
            }}
          />
        </div>
      </fieldset>
    </div>
  );
}

function RuleOptions({
  values,
  onChange,
  previewCount,
}: SectionProps & { previewCount: number | null | undefined }) {
  return (
    <>
      <div className="flex min-w-0 flex-col gap-field">
        <span className="type-label text-muted-foreground">Repeat</span>
        <Segmented
          aria-label="Repeat"
          options={REPEAT_OPTIONS}
          value={values.repeat}
          sizing={segmentSizing(REPEAT_OPTIONS)}
          onValueChange={(repeat) => {
            onChange({ repeat });
          }}
        />
      </div>

      <div className="flex min-w-0 flex-col gap-field">
        <span className="type-label text-muted-foreground">Expires</span>
        <Segmented
          aria-label="Expires"
          options={EXPIRY_OPTIONS}
          value={values.expiry}
          sizing={segmentSizing(EXPIRY_OPTIONS)}
          onValueChange={(expiry) => {
            onChange({ expiry });
          }}
        />
      </div>

      <details className="group flex flex-col gap-field">
        <summary className="flex cursor-pointer list-none items-center gap-inline type-label font-medium text-muted-foreground select-none">
          <ChevronDown
            aria-hidden="true"
            className="size-icon transition-transform duration-(--dur-fast) group-open:rotate-180"
          />
          Advanced
        </summary>
        <div className="flex min-w-0 flex-col gap-field">
          <span className="type-label text-muted-foreground">Sustained for</span>
          <Segmented
            aria-label="Sustained for"
            options={FOR_OPTIONS}
            value={values.forSeconds}
            sizing={segmentSizing(FOR_OPTIONS)}
            onValueChange={(forSeconds) => {
              onChange({ forSeconds });
            }}
          />
        </div>
      </details>

      <PreviewLine count={previewCount} />
    </>
  );
}

interface FullAlertFormProps {
  values: SheetFormValues;
  onChange: (patch: Partial<SheetFormValues>) => void;
  previewCount: number | null | undefined;
  pxDecimals: number;
}

export function FullAlertForm({ values, onChange, previewCount, pxDecimals }: FullAlertFormProps) {
  return (
    <>
      <PriceFields values={values} onChange={onChange} pxDecimals={pxDecimals} />
      <RuleOptions values={values} onChange={onChange} previewCount={previewCount} />
    </>
  );
}
