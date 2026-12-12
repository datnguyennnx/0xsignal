import type { SegmentedOption } from "@/components/ui/segmented";
import { INTERFACE_GROUPS, SETTINGS_ITEMS, rangeSpec } from "@/features/settings/settings-schema";
import { useAppearanceStore } from "@/stores/use-appearance-store";
import type {
  DensityPreset,
  LightMotion,
  MarketColorsPreset,
  RadiusPreset,
  UiScalePreset,
} from "@/lib/appearance";

import { RangeField, SegmentedField, SettingsGroup, type RangeSpec } from "./field-kit";

const LAYOUT_GROUP = INTERFACE_GROUPS.layout;
const LIGHTING_GROUP = INTERFACE_GROUPS.lighting;
const DATA_GROUP = INTERFACE_GROUPS.data;

const DENSITY_OPTIONS: readonly SegmentedOption<DensityPreset>[] = SETTINGS_ITEMS.density.options;

const UI_SCALE_OPTIONS: readonly SegmentedOption<UiScalePreset>[] = SETTINGS_ITEMS.uiScale.options;

const RADIUS_OPTIONS: readonly SegmentedOption<RadiusPreset>[] = SETTINGS_ITEMS.radius.options;

const LIGHT_MOTION_OPTIONS: readonly SegmentedOption<LightMotion>[] =
  SETTINGS_ITEMS.lightMotion.options;

const MARKET_COLORS_OPTIONS: readonly SegmentedOption<MarketColorsPreset>[] =
  SETTINGS_ITEMS.marketColors.options;

const SUN_AZIMUTH_RANGE: RangeSpec = rangeSpec(SETTINGS_ITEMS.sunAzimuth);
const SUN_ELEVATION_RANGE: RangeSpec = rangeSpec(SETTINGS_ITEMS.sunElevation);
const AMBIENT_RANGE: RangeSpec = rangeSpec(SETTINGS_ITEMS.ambientIntensity);
const NOISE_RANGE: RangeSpec = rangeSpec(SETTINGS_ITEMS.noise);

export function LayoutGroup() {
  const density = useAppearanceStore((state) => state.density);
  const uiScale = useAppearanceStore((state) => state.uiScale);
  const radius = useAppearanceStore((state) => state.radius);
  const lightMotion = useAppearanceStore((state) => state.lightMotion);
  const sunAzimuth = useAppearanceStore((state) => state.sunAzimuth);
  const sunElevation = useAppearanceStore((state) => state.sunElevation);

  return (
    <SettingsGroup
      id={LAYOUT_GROUP.id}
      title={LAYOUT_GROUP.title}
      description={LAYOUT_GROUP.description}
    >
      <SegmentedField
        label={SETTINGS_ITEMS.density.label}
        hint={SETTINGS_ITEMS.density.hint}
        value={density}
        options={DENSITY_OPTIONS}
        onChange={SETTINGS_ITEMS.density.apply}
      />
      <SegmentedField
        label={SETTINGS_ITEMS.uiScale.label}
        hint={SETTINGS_ITEMS.uiScale.hint}
        value={uiScale}
        options={UI_SCALE_OPTIONS}
        onChange={SETTINGS_ITEMS.uiScale.apply}
      />
      <SegmentedField
        label={SETTINGS_ITEMS.radius.label}
        hint={SETTINGS_ITEMS.radius.hint}
        value={radius}
        options={RADIUS_OPTIONS}
        onChange={SETTINGS_ITEMS.radius.apply}
      />
      <SegmentedField
        label={SETTINGS_ITEMS.lightMotion.label}
        hint={SETTINGS_ITEMS.lightMotion.hint}
        value={lightMotion}
        options={LIGHT_MOTION_OPTIONS}
        onChange={SETTINGS_ITEMS.lightMotion.apply}
      />
      <RangeField
        range={SUN_AZIMUTH_RANGE}
        value={sunAzimuth}
        onChange={SETTINGS_ITEMS.sunAzimuth.apply}
      />
      <RangeField
        range={SUN_ELEVATION_RANGE}
        value={sunElevation}
        onChange={SETTINGS_ITEMS.sunElevation.apply}
      />
    </SettingsGroup>
  );
}

export function LightingGroup() {
  const ambientIntensity = useAppearanceStore((state) => state.ambientIntensity);
  const noise = useAppearanceStore((state) => state.noise);

  return (
    <SettingsGroup
      id={LIGHTING_GROUP.id}
      title={LIGHTING_GROUP.title}
      description={LIGHTING_GROUP.description}
    >
      <RangeField
        range={AMBIENT_RANGE}
        value={ambientIntensity}
        onChange={SETTINGS_ITEMS.ambientIntensity.apply}
      />
      <RangeField range={NOISE_RANGE} value={noise} onChange={SETTINGS_ITEMS.noise.apply} />
    </SettingsGroup>
  );
}

export function DataGroup() {
  const marketColors = useAppearanceStore((state) => state.marketColors);

  return (
    <SettingsGroup id={DATA_GROUP.id} title={DATA_GROUP.title} description={DATA_GROUP.description}>
      <SegmentedField
        label={SETTINGS_ITEMS.marketColors.label}
        hint={SETTINGS_ITEMS.marketColors.hint}
        value={marketColors}
        options={MARKET_COLORS_OPTIONS}
        onChange={SETTINGS_ITEMS.marketColors.apply}
      />
    </SettingsGroup>
  );
}
