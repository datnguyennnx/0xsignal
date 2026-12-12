import type { SyntheticEvent } from "react";

import type { SettingsSliderItem } from "@/features/settings/settings-schema";
import { useAppearanceStore } from "@/stores/use-appearance-store";

const ROW_CLASS = "flex min-h-[3.25rem] w-full min-w-0 items-center gap-3 px-[1rem]";
const LABEL_CLASS = "w-[6.75rem] shrink-0 truncate text-[0.9375rem] font-normal text-foreground";
const INPUT_CLASS =
  "h-(--hit-min) min-h-(--control-h) min-w-0 flex-1 cursor-pointer accent-(--selected-ink)";
const VALUE_CLASS = "w-14 shrink-0 text-right text-[0.8125rem] tabular-nums text-muted-foreground";

function formatSliderValue(item: SettingsSliderItem, value: number): string {
  return `${value.toFixed(item.decimals)}${item.unit}`;
}

export function MobileSliderRow({ item }: { readonly item: SettingsSliderItem }) {
  const value = useAppearanceStore((state) => state[item.field]) ?? item.min;
  const formatted = formatSliderValue(item, value);

  const applyInput = (event: SyntheticEvent<HTMLInputElement>): void => {
    const next = Number(event.currentTarget.value);
    if (next !== value) item.apply(next);
  };

  return (
    <label
      data-slot="mobile-settings-slider"
      data-row={item.id}
      data-slider={item.field}
      className={ROW_CLASS}
    >
      <span className={LABEL_CLASS}>{item.label}</span>
      <input
        type="range"
        aria-label={item.label}
        aria-valuetext={formatted}
        className={INPUT_CLASS}
        min={item.min}
        max={item.max}
        step={item.step}
        value={value}
        onInput={applyInput}
        onChange={applyInput}
      />
      <span aria-hidden="true" data-slot="mobile-settings-slider-value" className={VALUE_CLASS}>
        {formatted}
      </span>
    </label>
  );
}
