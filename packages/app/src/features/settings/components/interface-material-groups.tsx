import type { SegmentedOption } from "@/components/ui/segmented";
import { applySliderValue } from "@/features/settings/settings-actions";
import {
  INTERFACE_GROUPS,
  SETTINGS_ITEMS,
  rangeSpec,
} from "@/features/settings/settings-definitions";
import { useAppearanceStore } from "@/stores/use-appearance-store";
import {
  DEFAULT_MATERIAL,
  MATERIAL_KEYS,
  MATERIAL_PRESETS,
  type MaterialPreset,
} from "@/lib/appearance";

import { RangeField, SegmentedField, SettingsGroup } from "./field-kit";

const MATERIAL_GROUP = INTERFACE_GROUPS.material;

const presetLabel = (preset: MaterialPreset): string =>
  preset === "custom" ? "Custom" : `${preset.charAt(0).toUpperCase()}${preset.slice(1)}`;

const PRESET_OPTIONS: readonly SegmentedOption<MaterialPreset>[] =
  SETTINGS_ITEMS.materialPreset.options;

export function MaterialGroup() {
  const state = useAppearanceStore();
  const setMaterialPreset = useAppearanceStore((store) => store.setMaterialPreset);
  const preset = state.materialPreset;
  const presetBase = preset === "custom" ? undefined : MATERIAL_PRESETS[preset];
  const modified =
    presetBase === undefined ||
    MATERIAL_KEYS.some((key) => (state[key] ?? DEFAULT_MATERIAL[key]) !== presetBase[key]);

  return (
    <SettingsGroup
      id={MATERIAL_GROUP.id}
      title={MATERIAL_GROUP.title}
      description={MATERIAL_GROUP.description}
    >
      <SegmentedField
        label={SETTINGS_ITEMS.materialPreset.desktopLabel ?? SETTINGS_ITEMS.materialPreset.label}
        hint={SETTINGS_ITEMS.materialPreset.hint}
        value={preset}
        options={PRESET_OPTIONS}
        onChange={setMaterialPreset}
      />
      {modified ? (
        <output className="type-data text-muted-foreground">
          {presetBase === undefined
            ? "Custom material: slider overrides are active."
            : `Modified from ${presetLabel(preset)}: slider overrides are active.`}
        </output>
      ) : null}
      {MATERIAL_KEYS.map((key) => {
        const item = SETTINGS_ITEMS[key];
        return (
          <RangeField
            key={key}
            range={rangeSpec(item)}
            value={state[key] ?? DEFAULT_MATERIAL[key]}
            onChange={(value) => {
              applySliderValue(item.field, value);
            }}
          />
        );
      })}
    </SettingsGroup>
  );
}
