import type { SegmentedOption } from "@/components/ui/segmented";
import { useAppearanceStore } from "@/stores/use-appearance-store";
import {
  DEFAULT_MATERIAL,
  MATERIAL_PRESETS,
  MATERIAL_KEYS,
  MATERIAL_SPEC,
  type MaterialPreset,
  type MaterialPresetName,
  type MaterialPrefs,
} from "@/lib/appearance";

import { RangeField, SegmentedField, SettingsGroup, type RangeSpec } from "./field-kit";

type MaterialKey = (typeof MATERIAL_KEYS)[number];

const presetLabel = (preset: MaterialPreset): string =>
  preset === "custom" ? "Custom" : `${preset.charAt(0).toUpperCase()}${preset.slice(1)}`;

const isMaterialPresetName = (value: string): value is MaterialPresetName =>
  value in MATERIAL_PRESETS;

const PRESET_OPTIONS: readonly SegmentedOption<MaterialPreset>[] = Object.keys(MATERIAL_PRESETS)
  .filter((value) => isMaterialPresetName(value))
  .map((preset) => ({ value: preset, label: presetLabel(preset) }));

const MATERIAL_RANGES: Record<MaterialKey, RangeSpec> = {
  materialAlpha: {
    label: "Fill alpha",
    hint: "Opacity of material fills; higher is more solid.",
    ...MATERIAL_SPEC.materialAlpha,
  },
  materialBlur: {
    label: "Blur",
    hint: "Backdrop blur behind panels and overlays.",
    ...MATERIAL_SPEC.materialBlur,
    step: 1,
    decimals: 0,
  },
  materialSaturation: {
    label: "Saturation",
    hint: "Backdrop color intensity through the material.",
    ...MATERIAL_SPEC.materialSaturation,
  },
  materialTint: {
    label: "Tint",
    hint: "Color wash mixed into the material fill.",
    ...MATERIAL_SPEC.materialTint,
  },
  materialSpecular: {
    label: "Specular",
    hint: "Brightness of the specular highlight.",
    ...MATERIAL_SPEC.materialSpecular,
  },
  materialRefraction: {
    label: "Refraction",
    hint: "Light bending at the material edge.",
    ...MATERIAL_SPEC.materialRefraction,
  },
  materialEdge: {
    label: "Edge",
    hint: "Rim and bevel definition around surfaces.",
    ...MATERIAL_SPEC.materialEdge,
  },
  materialSheen: {
    label: "Sheen",
    hint: "Specular sheen across the material.",
    ...MATERIAL_SPEC.materialSheen,
  },
  scrim: {
    label: "Scrim",
    hint: "Dimming behind dialogs and menus.",
    ...MATERIAL_SPEC.scrim,
  },
};

export function MaterialGroup() {
  const state = useAppearanceStore();
  const setMaterialPreset = useAppearanceStore((store) => store.setMaterialPreset);
  const update = useAppearanceStore((store) => store.update);
  const preset = state.materialPreset;
  const presetBase = preset === "custom" ? undefined : MATERIAL_PRESETS[preset];
  const modified =
    presetBase === undefined ||
    MATERIAL_KEYS.some((key) => (state[key] ?? DEFAULT_MATERIAL[key]) !== presetBase[key]);

  const setMaterial = (key: MaterialKey, value: number): void => {
    const patch: Partial<MaterialPrefs> = { [key]: value };
    update(patch);
  };

  return (
    <SettingsGroup
      id="material"
      title="Material"
      description="Preset, material fill, backdrop blur, rim light and the scrim behind overlays."
    >
      <SegmentedField
        label="Preset"
        hint="Material recipe for every surface; sliders below fine-tune it."
        value={preset}
        options={PRESET_OPTIONS}
        onChange={(next) => {
          setMaterialPreset(next);
        }}
      />
      {modified ? (
        <output className="type-data text-muted-foreground">
          {presetBase === undefined
            ? "Custom material: slider overrides are active."
            : `Modified from ${presetLabel(preset)}: slider overrides are active.`}
        </output>
      ) : null}
      {MATERIAL_KEYS.map((key) => (
        <RangeField
          key={key}
          range={MATERIAL_RANGES[key]}
          value={state[key] ?? DEFAULT_MATERIAL[key]}
          onChange={(value) => {
            setMaterial(key, value);
          }}
        />
      ))}
    </SettingsGroup>
  );
}
