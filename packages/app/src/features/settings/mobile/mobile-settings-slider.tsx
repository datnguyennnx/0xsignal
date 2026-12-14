import { GlassSlider } from "@/components/ui/glass-slider";
import type { SettingsSliderItem } from "@/features/settings/settings-schema";
import { useAppearanceStore } from "@/stores/use-appearance-store";

const ROW_CLASS = "flex w-full min-w-0 flex-col px-[1rem] py-[0.5rem]";

function formatSliderValue(item: SettingsSliderItem, value: number): string {
  return `${value.toFixed(item.decimals)}${item.unit}`;
}

export function MobileSliderRow({ item }: { readonly item: SettingsSliderItem }) {
  const value = useAppearanceStore((state) => state[item.field]) ?? item.min;

  return (
    <div
      data-slot="mobile-settings-slider"
      data-row={item.id}
      data-slider={item.field}
      className={ROW_CLASS}
    >
      <GlassSlider
        label={item.label}
        value={value}
        min={item.min}
        max={item.max}
        step={item.step}
        onChange={item.apply}
        format={(next) => formatSliderValue(item, next)}
        valueSlot="mobile-settings-slider-value"
      />
    </div>
  );
}
