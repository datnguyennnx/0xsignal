import type { SegmentedOption } from "@/components/ui/segmented";
import { useAppearanceStore } from "@/stores/use-appearance-store";
import {
  AMBIENT_SPEC,
  NOISE_SPEC,
  SUN_AZIMUTH_SPEC,
  SUN_ELEVATION_SPEC,
  type DensityPreset,
  type LightMotion,
  type MarketColorsPreset,
  type RadiusPreset,
  type UiScalePreset,
} from "@/lib/appearance";

import { RangeField, SegmentedField, SettingsGroup, type RangeSpec } from "./field-kit";

const DENSITY_OPTIONS: readonly SegmentedOption<DensityPreset>[] = [
  { value: "compact", label: "Compact" },
  { value: "comfortable", label: "Comfortable" },
  { value: "spacious", label: "Spacious" },
];

const UI_SCALE_OPTIONS: readonly SegmentedOption<UiScalePreset>[] = [
  { value: "small", label: "Small" },
  { value: "default", label: "Default" },
  { value: "large", label: "Large" },
  { value: "xl", label: "XL" },
];

const RADIUS_OPTIONS: readonly SegmentedOption<RadiusPreset>[] = [
  { value: "sharp", label: "Sharp" },
  { value: "default", label: "Default" },
  { value: "round", label: "Round" },
];

const LIGHT_MOTION_OPTIONS: readonly SegmentedOption<LightMotion>[] = [
  { value: "off", label: "Off" },
  { value: "subtle", label: "Subtle" },
  { value: "full", label: "Full" },
];

const MARKET_COLORS_OPTIONS: readonly SegmentedOption<MarketColorsPreset>[] = [
  { value: "default", label: "Default" },
  { value: "swapped", label: "Swapped" },
  { value: "colorblind", label: "Colorblind" },
];

const SUN_AZIMUTH_RANGE: RangeSpec = {
  label: "Sun azimuth",
  hint: "Bearing of the key light in degrees.",
  ...SUN_AZIMUTH_SPEC,
  step: 1,
  decimals: 0,
};

const SUN_ELEVATION_RANGE: RangeSpec = {
  label: "Sun elevation",
  hint: "Height of the key light above the horizon.",
  ...SUN_ELEVATION_SPEC,
  step: 1,
  decimals: 0,
};

const AMBIENT_RANGE: RangeSpec = {
  label: "Ambient intensity",
  hint: "Strength of the colored wash behind the interface.",
  ...AMBIENT_SPEC,
};

const NOISE_RANGE: RangeSpec = {
  label: "Noise",
  hint: "Film grain layered over the backdrop.",
  ...NOISE_SPEC,
};

export function LayoutGroup() {
  const density = useAppearanceStore((state) => state.density);
  const uiScale = useAppearanceStore((state) => state.uiScale);
  const radius = useAppearanceStore((state) => state.radius);
  const lightMotion = useAppearanceStore((state) => state.lightMotion);
  const sunAzimuth = useAppearanceStore((state) => state.sunAzimuth);
  const sunElevation = useAppearanceStore((state) => state.sunElevation);
  const update = useAppearanceStore((state) => state.update);

  return (
    <SettingsGroup
      id="layout"
      title="Layout"
      description="Spacing, text size, corners and light behavior."
    >
      <SegmentedField
        label="Density"
        hint="Spacing between elements."
        value={density}
        options={DENSITY_OPTIONS}
        onChange={(value) => {
          update({ density: value });
        }}
      />
      <SegmentedField
        label="Text size"
        hint="Base scale for all text."
        value={uiScale}
        options={UI_SCALE_OPTIONS}
        onChange={(value) => {
          update({ uiScale: value });
        }}
      />
      <SegmentedField
        label="Corners"
        hint="Roundness of panels and controls."
        value={radius}
        options={RADIUS_OPTIONS}
        onChange={(value) => {
          update({ radius: value });
        }}
      />
      <SegmentedField
        label="Light motion"
        hint="Sun and rim parallax that follow the pointer."
        value={lightMotion}
        options={LIGHT_MOTION_OPTIONS}
        onChange={(value) => {
          update({ lightMotion: value });
        }}
      />
      <RangeField
        range={SUN_AZIMUTH_RANGE}
        value={sunAzimuth}
        onChange={(value) => {
          update({ sunAzimuth: value });
        }}
      />
      <RangeField
        range={SUN_ELEVATION_RANGE}
        value={sunElevation}
        onChange={(value) => {
          update({ sunElevation: value });
        }}
      />
    </SettingsGroup>
  );
}

export function LightingGroup() {
  const ambientIntensity = useAppearanceStore((state) => state.ambientIntensity);
  const noise = useAppearanceStore((state) => state.noise);
  const update = useAppearanceStore((state) => state.update);

  return (
    <SettingsGroup
      id="lighting"
      title="Lighting"
      description="Ambient light and film grain behind the interface."
    >
      <RangeField
        range={AMBIENT_RANGE}
        value={ambientIntensity}
        onChange={(value) => {
          update({ ambientIntensity: value });
        }}
      />
      <RangeField
        range={NOISE_RANGE}
        value={noise}
        onChange={(value) => {
          update({ noise: value });
        }}
      />
    </SettingsGroup>
  );
}

export function DataGroup() {
  const marketColors = useAppearanceStore((state) => state.marketColors);
  const update = useAppearanceStore((state) => state.update);

  return (
    <SettingsGroup id="data" title="Data" description="How gains and losses are colored.">
      <SegmentedField
        label="Market colors"
        hint="Gain and loss palette."
        value={marketColors}
        options={MARKET_COLORS_OPTIONS}
        onChange={(value) => {
          update({ marketColors: value });
        }}
      />
    </SettingsGroup>
  );
}
