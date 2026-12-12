import type {
  DensityPreset,
  LightMotion,
  MarketColorsPreset,
  MaterialPreset,
  RadiusPreset,
  UiScalePreset,
} from "@/lib/appearance";
import {
  AMBIENT_SPEC,
  DEFAULT_APPEARANCE,
  DEFAULT_MATERIAL,
  MATERIAL_KEYS,
  MATERIAL_PRESETS,
  MATERIAL_SPEC,
  NOISE_SPEC,
  SUN_AZIMUTH_SPEC,
  SUN_ELEVATION_SPEC,
} from "@/lib/appearance";
import type { ThemePreference } from "@/lib/apply-theme";
import { useAppearanceStore } from "@/stores/use-appearance-store";
import { useAppStore } from "@/stores/use-app-store";
import { useLayoutStore } from "@/stores/use-layout-store";

export type SettingsScreenId =
  | "appearance"
  | "display"
  | "material"
  | "material-surface"
  | "material-optics"
  | "lighting";

export type SettingsChoiceField =
  | "theme"
  | "density"
  | "uiScale"
  | "radius"
  | "marketColors"
  | "lightMotion"
  | "materialPreset";

export type SettingsSliderField =
  | "materialAlpha"
  | "materialBlur"
  | "materialSaturation"
  | "materialTint"
  | "materialSpecular"
  | "materialRefraction"
  | "materialEdge"
  | "materialSheen"
  | "scrim"
  | "sunAzimuth"
  | "sunElevation"
  | "ambientIntensity"
  | "noise";

export interface SettingsSnapshot {
  readonly theme: ThemePreference;
  readonly density: DensityPreset;
  readonly uiScale: UiScalePreset;
  readonly radius: RadiusPreset;
  readonly marketColors: MarketColorsPreset;
  readonly lightMotion: LightMotion;
  readonly materialPreset: MaterialPreset;
}

interface SettingsOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
}

interface SettingsChoiceValues {
  theme: ThemePreference;
  density: DensityPreset;
  uiScale: UiScalePreset;
  radius: RadiusPreset;
  marketColors: MarketColorsPreset;
  lightMotion: LightMotion;
  materialPreset: MaterialPreset;
}

type SettingsChoiceValue = SettingsChoiceValues[SettingsChoiceField];

export interface SettingsChoiceItem {
  readonly id: string;
  readonly type: "choice";
  readonly label: string;
  readonly desktopLabel?: string;
  readonly hint: string;
  readonly field: SettingsChoiceField;
  readonly options: readonly SettingsOption<SettingsChoiceValue>[];
  readonly presentation?: "cards";
  readonly apply: (value: string) => void;
}

export interface SettingsSliderItem {
  readonly id: string;
  readonly type: "slider";
  readonly label: string;
  readonly desktopLabel?: string;
  readonly hint: string;
  readonly field: SettingsSliderField;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly decimals: number;
  readonly unit: string;
  readonly apply: (value: number) => void;
}

export interface SettingsLinkItem {
  readonly id: string;
  readonly type: "link";
  readonly label: string;
  readonly target: SettingsScreenId;
  readonly detail: string;
}

export type SettingsItem = SettingsChoiceItem | SettingsSliderItem | SettingsLinkItem;

export interface SettingsAction {
  readonly id: string;
  readonly type: "action";
  readonly label: string;
  readonly run: () => void;
}

interface SettingsGroup {
  readonly footer: string;
  readonly items: readonly SettingsItem[];
  readonly reset: SettingsAction;
}

export interface SettingsScreen {
  readonly id: SettingsScreenId;
  readonly label: string;
  readonly summaryItemId: string;
  readonly parent?: SettingsScreenId;
  readonly group: SettingsGroup;
}

export interface SettingsInterfaceGroup {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly items: readonly SettingsItem[];
}

const THEME_OPTIONS = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
] as const satisfies readonly SettingsOption[];

const DENSITY_OPTIONS = [
  { value: "compact", label: "Compact" },
  { value: "comfortable", label: "Comfortable" },
  { value: "spacious", label: "Spacious" },
] as const satisfies readonly SettingsOption[];

const UI_SCALE_OPTIONS = [
  { value: "small", label: "Small" },
  { value: "default", label: "Default" },
  { value: "large", label: "Large" },
  { value: "xl", label: "XL" },
] as const satisfies readonly SettingsOption[];

const RADIUS_OPTIONS = [
  { value: "sharp", label: "Sharp" },
  { value: "default", label: "Default" },
  { value: "round", label: "Round" },
] as const satisfies readonly SettingsOption[];

const MARKET_COLORS_OPTIONS = [
  { value: "default", label: "Default" },
  { value: "swapped", label: "Swapped" },
  { value: "colorblind", label: "Colorblind" },
] as const satisfies readonly SettingsOption[];

const LIGHT_MOTION_OPTIONS = [
  { value: "off", label: "Off" },
  { value: "subtle", label: "Subtle" },
  { value: "full", label: "Full" },
] as const satisfies readonly SettingsOption[];

const MATERIAL_PRESET_OPTIONS = [
  { value: "clear", label: "Clear" },
  { value: "frosted", label: "Frosted" },
  { value: "liquid", label: "Liquid" },
  { value: "satin", label: "Satin" },
  { value: "smoked", label: "Smoked" },
] as const satisfies readonly SettingsOption[];

function optionValue<T extends SettingsOption>(
  options: readonly T[],
  value: string,
): T["value"] | undefined {
  return options.find((option) => option.value === value)?.value;
}

const writeTheme = (value: string): void => {
  const next = optionValue(THEME_OPTIONS, value);
  if (next !== undefined) useAppStore.getState().setTheme(next);
};

const writeDensity = (value: string): void => {
  const next = optionValue(DENSITY_OPTIONS, value);
  if (next !== undefined) useAppearanceStore.getState().update({ density: next });
};

const writeUiScale = (value: string): void => {
  const next = optionValue(UI_SCALE_OPTIONS, value);
  if (next !== undefined) useAppearanceStore.getState().update({ uiScale: next });
};

const writeRadius = (value: string): void => {
  const next = optionValue(RADIUS_OPTIONS, value);
  if (next !== undefined) useAppearanceStore.getState().update({ radius: next });
};

const writeMarketColors = (value: string): void => {
  const next = optionValue(MARKET_COLORS_OPTIONS, value);
  if (next !== undefined) useAppearanceStore.getState().update({ marketColors: next });
};

const writeLightMotion = (value: string): void => {
  const next = optionValue(LIGHT_MOTION_OPTIONS, value);
  if (next !== undefined) useAppearanceStore.getState().update({ lightMotion: next });
};

const writeMaterialPreset = (value: string): void => {
  const next = optionValue(MATERIAL_PRESET_OPTIONS, value);
  if (next !== undefined) useAppearanceStore.getState().setMaterialPreset(next);
};

const THEME_ITEM = {
  id: "theme",
  type: "choice",
  label: "Theme",
  hint: "Color mode for this device.",
  field: "theme",
  options: THEME_OPTIONS,
  presentation: "cards",
  apply: writeTheme,
} as const satisfies SettingsChoiceItem;

const DENSITY_ITEM = {
  id: "density",
  type: "choice",
  label: "Density",
  hint: "Spacing between elements.",
  field: "density",
  options: DENSITY_OPTIONS,
  apply: writeDensity,
} as const satisfies SettingsChoiceItem;

const UI_SCALE_ITEM = {
  id: "ui-scale",
  type: "choice",
  label: "Text size",
  hint: "Base scale for all text.",
  field: "uiScale",
  options: UI_SCALE_OPTIONS,
  apply: writeUiScale,
} as const satisfies SettingsChoiceItem;

const RADIUS_ITEM = {
  id: "radius",
  type: "choice",
  label: "Corners",
  hint: "Roundness of panels and controls.",
  field: "radius",
  options: RADIUS_OPTIONS,
  apply: writeRadius,
} as const satisfies SettingsChoiceItem;

const MARKET_COLORS_ITEM = {
  id: "market-colors",
  type: "choice",
  label: "Market colors",
  hint: "Gain and loss palette.",
  field: "marketColors",
  options: MARKET_COLORS_OPTIONS,
  apply: writeMarketColors,
} as const satisfies SettingsChoiceItem;

const LIGHT_MOTION_ITEM = {
  id: "light-motion",
  type: "choice",
  label: "Light motion",
  hint: "Sun and rim parallax that follow the pointer.",
  field: "lightMotion",
  options: LIGHT_MOTION_OPTIONS,
  apply: writeLightMotion,
} as const satisfies SettingsChoiceItem;

const MATERIAL_PRESET_ITEM = {
  id: "material-preset",
  type: "choice",
  label: "Material preset",
  desktopLabel: "Preset",
  hint: "Material recipe for every surface; sliders below fine-tune it.",
  field: "materialPreset",
  options: MATERIAL_PRESET_OPTIONS,
  apply: writeMaterialPreset,
} as const satisfies SettingsChoiceItem;

const SLIDER_WRITERS = {
  materialAlpha: (value: number) => {
    useAppearanceStore.getState().update({ materialAlpha: value });
  },
  materialBlur: (value: number) => {
    useAppearanceStore.getState().update({ materialBlur: value });
  },
  materialSaturation: (value: number) => {
    useAppearanceStore.getState().update({ materialSaturation: value });
  },
  materialTint: (value: number) => {
    useAppearanceStore.getState().update({ materialTint: value });
  },
  materialSpecular: (value: number) => {
    useAppearanceStore.getState().update({ materialSpecular: value });
  },
  materialRefraction: (value: number) => {
    useAppearanceStore.getState().update({ materialRefraction: value });
  },
  materialEdge: (value: number) => {
    useAppearanceStore.getState().update({ materialEdge: value });
  },
  materialSheen: (value: number) => {
    useAppearanceStore.getState().update({ materialSheen: value });
  },
  scrim: (value: number) => {
    useAppearanceStore.getState().update({ scrim: value });
  },
  sunAzimuth: (value: number) => {
    useAppearanceStore.getState().update({ sunAzimuth: value });
  },
  sunElevation: (value: number) => {
    useAppearanceStore.getState().update({ sunElevation: value });
  },
  ambientIntensity: (value: number) => {
    useAppearanceStore.getState().update({ ambientIntensity: value });
  },
  noise: (value: number) => {
    useAppearanceStore.getState().update({ noise: value });
  },
} satisfies Record<SettingsSliderField, (value: number) => void>;

type SliderDefinition = Omit<SettingsSliderItem, "type" | "apply">;

function sliderItem(definition: SliderDefinition): SettingsSliderItem {
  return { ...definition, type: "slider", apply: SLIDER_WRITERS[definition.field] };
}

type MaterialKey = (typeof MATERIAL_KEYS)[number];

type MaterialSliderRow = Omit<SliderDefinition, "field" | "min" | "max">;

const MATERIAL_SLIDER_ROWS = {
  materialAlpha: {
    id: "material-alpha",
    label: "Fill alpha",
    hint: "Opacity of material fills; higher is more solid.",
    step: 0.01,
    decimals: 2,
    unit: "",
  },
  materialBlur: {
    id: "material-blur",
    label: "Blur",
    hint: "Backdrop blur behind panels and overlays.",
    step: 1,
    decimals: 0,
    unit: "px",
  },
  materialSaturation: {
    id: "material-saturation",
    label: "Saturation",
    hint: "Backdrop color intensity through the material.",
    step: 0.01,
    decimals: 2,
    unit: "×",
  },
  materialTint: {
    id: "material-tint",
    label: "Tint",
    hint: "Color wash mixed into the material fill.",
    step: 0.01,
    decimals: 2,
    unit: "",
  },
  materialSpecular: {
    id: "material-specular",
    label: "Specular",
    hint: "Brightness of the specular highlight.",
    step: 0.01,
    decimals: 2,
    unit: "",
  },
  materialRefraction: {
    id: "material-refraction",
    label: "Refraction",
    hint: "Light bending at the material edge.",
    step: 0.01,
    decimals: 2,
    unit: "",
  },
  materialEdge: {
    id: "material-edge",
    label: "Edge",
    hint: "Rim and bevel definition around surfaces.",
    step: 0.01,
    decimals: 2,
    unit: "",
  },
  materialSheen: {
    id: "material-sheen",
    label: "Sheen",
    hint: "Specular sheen across the material.",
    step: 0.01,
    decimals: 2,
    unit: "",
  },
  scrim: {
    id: "material-scrim",
    label: "Scrim",
    hint: "Dimming behind dialogs and menus.",
    step: 0.01,
    decimals: 2,
    unit: "",
  },
} as const satisfies Record<MaterialKey, MaterialSliderRow>;

function materialSlider(field: MaterialKey): SettingsSliderItem {
  return {
    ...MATERIAL_SLIDER_ROWS[field],
    type: "slider",
    field,
    ...MATERIAL_SPEC[field],
    apply: SLIDER_WRITERS[field],
  };
}

const MATERIAL_ITEMS: Record<MaterialKey, SettingsSliderItem> = {
  materialAlpha: materialSlider("materialAlpha"),
  materialBlur: materialSlider("materialBlur"),
  materialSaturation: materialSlider("materialSaturation"),
  materialTint: materialSlider("materialTint"),
  materialSpecular: materialSlider("materialSpecular"),
  materialRefraction: materialSlider("materialRefraction"),
  materialEdge: materialSlider("materialEdge"),
  materialSheen: materialSlider("materialSheen"),
  scrim: materialSlider("scrim"),
};

const SUN_AZIMUTH_ITEM = sliderItem({
  id: "sun-azimuth",
  label: "Sun azimuth",
  hint: "Bearing of the key light in degrees.",
  field: "sunAzimuth",
  ...SUN_AZIMUTH_SPEC,
  step: 1,
  decimals: 0,
  unit: "°",
});

const SUN_ELEVATION_ITEM = sliderItem({
  id: "sun-elevation",
  label: "Sun elevation",
  hint: "Height of the key light above the horizon.",
  field: "sunElevation",
  ...SUN_ELEVATION_SPEC,
  step: 1,
  decimals: 0,
  unit: "°",
});

const AMBIENT_ITEM = sliderItem({
  id: "ambient-intensity",
  label: "Ambient",
  desktopLabel: "Ambient intensity",
  hint: "Strength of the colored wash behind the interface.",
  field: "ambientIntensity",
  ...AMBIENT_SPEC,
  step: 0.01,
  decimals: 2,
  unit: "",
});

const GRAIN_ITEM = sliderItem({
  id: "light-noise",
  label: "Grain",
  desktopLabel: "Noise",
  hint: "Film grain layered over the backdrop.",
  field: "noise",
  ...NOISE_SPEC,
  step: 0.01,
  decimals: 2,
  unit: "",
});

const SURFACE_LINK_ITEM = {
  id: "open-material-surface",
  type: "link",
  label: "Surface",
  target: "material-surface",
  detail: "5 sliders",
} as const satisfies SettingsLinkItem;

const OPTICS_LINK_ITEM = {
  id: "open-material-optics",
  type: "link",
  label: "Optics",
  target: "material-optics",
  detail: "4 sliders",
} as const satisfies SettingsLinkItem;

const LIGHTING_LINK_ITEM = {
  id: "open-lighting",
  type: "link",
  label: "Lighting",
  target: "lighting",
  detail: "4 sliders",
} as const satisfies SettingsLinkItem;

export const SETTINGS_ITEMS = {
  theme: THEME_ITEM,
  density: DENSITY_ITEM,
  uiScale: UI_SCALE_ITEM,
  radius: RADIUS_ITEM,
  marketColors: MARKET_COLORS_ITEM,
  lightMotion: LIGHT_MOTION_ITEM,
  materialPreset: MATERIAL_PRESET_ITEM,
  ...MATERIAL_ITEMS,
  sunAzimuth: SUN_AZIMUTH_ITEM,
  sunElevation: SUN_ELEVATION_ITEM,
  ambientIntensity: AMBIENT_ITEM,
  noise: GRAIN_ITEM,
  surfaceLink: SURFACE_LINK_ITEM,
  opticsLink: OPTICS_LINK_ITEM,
  lightingLink: LIGHTING_LINK_ITEM,
} as const;

export function rangeSpec(item: SettingsSliderItem): {
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  decimals: number;
} {
  return {
    label: item.desktopLabel ?? item.label,
    hint: item.hint,
    min: item.min,
    max: item.max,
    step: item.step,
    decimals: item.decimals,
  };
}

const resetAppearance = (): void => {
  useAppStore.getState().setTheme("system");
  useAppearanceStore.getState().setWallpaper({ preset: DEFAULT_APPEARANCE.wallpaper.preset });
};

const resetDisplay = (): void => {
  useAppearanceStore.getState().update({
    density: DEFAULT_APPEARANCE.density,
    uiScale: DEFAULT_APPEARANCE.uiScale,
    radius: DEFAULT_APPEARANCE.radius,
    marketColors: DEFAULT_APPEARANCE.marketColors,
  });
};

const resetMaterial = (): void => {
  useAppearanceStore.getState().update({ lightMotion: DEFAULT_APPEARANCE.lightMotion });
  useAppearanceStore.getState().setMaterialPreset(DEFAULT_APPEARANCE.materialPreset);
};

function materialBase() {
  const preset = useAppearanceStore.getState().materialPreset;
  return preset === "custom" ? DEFAULT_MATERIAL : MATERIAL_PRESETS[preset];
}

const resetMaterialSurface = (): void => {
  const base = materialBase();
  useAppearanceStore.getState().update({
    materialAlpha: base.materialAlpha,
    materialBlur: base.materialBlur,
    materialSaturation: base.materialSaturation,
    materialTint: base.materialTint,
    scrim: base.scrim,
  });
};

const resetMaterialOptics = (): void => {
  const base = materialBase();
  useAppearanceStore.getState().update({
    materialSpecular: base.materialSpecular,
    materialRefraction: base.materialRefraction,
    materialEdge: base.materialEdge,
    materialSheen: base.materialSheen,
  });
};

const resetLighting = (): void => {
  useAppearanceStore.getState().update({
    sunAzimuth: DEFAULT_APPEARANCE.sunAzimuth,
    sunElevation: DEFAULT_APPEARANCE.sunElevation,
    ambientIntensity: DEFAULT_APPEARANCE.ambientIntensity,
    noise: DEFAULT_APPEARANCE.noise,
  });
};

export const RESET_ALL_SETTINGS: SettingsAction = {
  id: "reset-all",
  type: "action",
  label: "Reset all settings",
  run: () => {
    useAppearanceStore.getState().reset();
    useAppStore.getState().setTheme("system");
    useLayoutStore.getState().resetLayout();
  },
};

const APPEARANCE_GROUP: SettingsGroup = {
  footer: "Light, dark or system.",
  items: [THEME_ITEM],
  reset: {
    id: "reset-appearance",
    type: "action",
    label: "Reset appearance",
    run: resetAppearance,
  },
};

const DISPLAY_GROUP: SettingsGroup = {
  footer: "Spacing, text size, corners and market colors.",
  items: [DENSITY_ITEM, UI_SCALE_ITEM, RADIUS_ITEM, MARKET_COLORS_ITEM],
  reset: {
    id: "reset-display",
    type: "action",
    label: "Reset display",
    run: resetDisplay,
  },
};

const MATERIAL_GROUP: SettingsGroup = {
  footer: "Preset reshapes every surface; open a group to fine-tune it.",
  items: [
    LIGHT_MOTION_ITEM,
    MATERIAL_PRESET_ITEM,
    SURFACE_LINK_ITEM,
    OPTICS_LINK_ITEM,
    LIGHTING_LINK_ITEM,
  ],
  reset: {
    id: "reset-material",
    type: "action",
    label: "Reset material",
    run: resetMaterial,
  },
};

const SURFACE_GROUP: SettingsGroup = {
  footer: "Fill, blur, saturation, tint and the scrim behind overlays.",
  items: [
    MATERIAL_ITEMS.materialAlpha,
    MATERIAL_ITEMS.materialBlur,
    MATERIAL_ITEMS.materialSaturation,
    MATERIAL_ITEMS.materialTint,
    MATERIAL_ITEMS.scrim,
  ],
  reset: {
    id: "reset-material-surface",
    type: "action",
    label: "Reset surface",
    run: resetMaterialSurface,
  },
};

const OPTICS_GROUP: SettingsGroup = {
  footer: "Specular, refraction, edge and sheen of every surface.",
  items: [
    MATERIAL_ITEMS.materialSpecular,
    MATERIAL_ITEMS.materialRefraction,
    MATERIAL_ITEMS.materialEdge,
    MATERIAL_ITEMS.materialSheen,
  ],
  reset: {
    id: "reset-material-optics",
    type: "action",
    label: "Reset optics",
    run: resetMaterialOptics,
  },
};

const LIGHTING_GROUP: SettingsGroup = {
  footer: "Sun bearing, height, ambient wash and film grain.",
  items: [SUN_AZIMUTH_ITEM, SUN_ELEVATION_ITEM, AMBIENT_ITEM, GRAIN_ITEM],
  reset: {
    id: "reset-lighting",
    type: "action",
    label: "Reset lighting",
    run: resetLighting,
  },
};

export const SETTINGS_SCREENS: readonly SettingsScreen[] = [
  {
    id: "appearance",
    label: "Appearance",
    summaryItemId: THEME_ITEM.id,
    group: APPEARANCE_GROUP,
  },
  {
    id: "display",
    label: "Display",
    summaryItemId: DENSITY_ITEM.id,
    group: DISPLAY_GROUP,
  },
  {
    id: "material",
    label: "Material",
    summaryItemId: MATERIAL_PRESET_ITEM.id,
    group: MATERIAL_GROUP,
  },
];

const SETTINGS_DETAIL_SCREENS: readonly SettingsScreen[] = [
  {
    id: "material-surface",
    label: "Material surface",
    summaryItemId: MATERIAL_ITEMS.materialAlpha.id,
    parent: "material",
    group: SURFACE_GROUP,
  },
  {
    id: "material-optics",
    label: "Material optics",
    summaryItemId: MATERIAL_ITEMS.materialSpecular.id,
    parent: "material",
    group: OPTICS_GROUP,
  },
  {
    id: "lighting",
    label: "Lighting",
    summaryItemId: SUN_AZIMUTH_ITEM.id,
    parent: "material",
    group: LIGHTING_GROUP,
  },
];

export const SETTINGS_ALL_SCREENS: readonly SettingsScreen[] = [
  ...SETTINGS_SCREENS,
  ...SETTINGS_DETAIL_SCREENS,
];

export const INTERFACE_GROUPS = {
  theme: {
    id: "theme",
    title: "Theme",
    description: THEME_ITEM.hint,
    items: [THEME_ITEM],
  },
  layout: {
    id: "layout",
    title: "Layout",
    description: "Spacing, text size, corners and light behavior.",
    items: [
      DENSITY_ITEM,
      UI_SCALE_ITEM,
      RADIUS_ITEM,
      LIGHT_MOTION_ITEM,
      SUN_AZIMUTH_ITEM,
      SUN_ELEVATION_ITEM,
    ],
  },
  material: {
    id: "material",
    title: "Material",
    description: "Preset, material fill, backdrop blur, rim light and the scrim behind overlays.",
    items: [MATERIAL_PRESET_ITEM, ...MATERIAL_KEYS.map((field) => MATERIAL_ITEMS[field])],
  },
  lighting: {
    id: "lighting",
    title: "Lighting",
    description: "Ambient light and film grain behind the interface.",
    items: [AMBIENT_ITEM, GRAIN_ITEM],
  },
  data: {
    id: "data",
    title: "Data",
    description: "How gains and losses are colored.",
    items: [MARKET_COLORS_ITEM],
  },
} as const satisfies Record<string, SettingsInterfaceGroup>;

const SCREEN_IDS = [
  "appearance",
  "display",
  "material",
  "material-surface",
  "material-optics",
  "lighting",
] as const;

export function isSettingsScreenId(value: string | null): value is SettingsScreenId {
  return SCREEN_IDS.some((id) => id === value);
}

export function currentLabel(item: SettingsChoiceItem, snapshot: SettingsSnapshot): string {
  const value = snapshot[item.field];
  const option = item.options.find((candidate) => candidate.value === value);
  return option?.label ?? `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}

export function screenValue(screen: SettingsScreen, snapshot: SettingsSnapshot): string {
  const item = screen.group.items.find((candidate) => candidate.id === screen.summaryItemId);
  return item?.type === "choice" ? currentLabel(item, snapshot) : "";
}
