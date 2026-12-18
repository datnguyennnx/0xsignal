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
  MATERIAL_SPEC,
  NOISE_SPEC,
  SUN_AZIMUTH_SPEC,
  SUN_ELEVATION_SPEC,
} from "@/lib/appearance";
import type { ThemePreference } from "@/lib/apply-theme";

interface ThemeChoice {
  readonly value: ThemePreference;
  readonly label: string;
  readonly preview: "light" | "dark" | "split";
}

export const THEME_CHOICES = [
  { value: "light", label: "Light", preview: "light" },
  { value: "dark", label: "Dark", preview: "dark" },
  { value: "system", label: "System", preview: "split" },
] as const satisfies readonly ThemeChoice[];

interface SettingsChoiceValues {
  theme: ThemePreference;
  density: DensityPreset;
  uiScale: UiScalePreset;
  radius: RadiusPreset;
  marketColors: MarketColorsPreset;
  lightMotion: LightMotion;
  materialPreset: MaterialPreset;
}

export type SettingsChoiceField = keyof SettingsChoiceValues;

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

type SettingsLinkKey = "surfaceLink" | "opticsLink" | "lightingLink";

type SettingsItemKey = SettingsChoiceField | SettingsSliderField | SettingsLinkKey;

type SettingsChoiceControl = "segmented" | "menu" | "scale";

interface SettingsOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
  readonly swatch?: readonly [string, string];
}

const DENSITY_OPTIONS = [
  { value: "compact", label: "Compact" },
  { value: "comfortable", label: "Comfortable" },
  { value: "spacious", label: "Spacious" },
] as const satisfies readonly SettingsOption<DensityPreset>[];

const UI_SCALE_OPTIONS = [
  { value: "small", label: "Small" },
  { value: "default", label: "Default" },
  { value: "large", label: "Large" },
  { value: "xl", label: "XL" },
] as const satisfies readonly SettingsOption<UiScalePreset>[];

const RADIUS_OPTIONS = [
  { value: "sharp", label: "Sharp" },
  { value: "default", label: "Default" },
  { value: "round", label: "Round" },
] as const satisfies readonly SettingsOption<RadiusPreset>[];

const MARKET_COLORS_OPTIONS = [
  {
    value: "default",
    label: "Default",
    swatch: ["bg-(--market-up)", "bg-(--market-down)"],
  },
  {
    value: "swapped",
    label: "Swapped",
    swatch: ["bg-(--market-down)", "bg-(--market-up)"],
  },
  {
    value: "colorblind",
    label: "Colorblind",
    swatch: ["bg-(--market-cb-up)", "bg-(--market-cb-down)"],
  },
] as const satisfies readonly SettingsOption<MarketColorsPreset>[];

const LIGHT_MOTION_OPTIONS = [
  { value: "off", label: "Off" },
  { value: "subtle", label: "Subtle" },
  { value: "full", label: "Full" },
] as const satisfies readonly SettingsOption<LightMotion>[];

const MATERIAL_PRESET_OPTIONS = [
  { value: "clear", label: "Clear" },
  { value: "frosted", label: "Frosted" },
  { value: "liquid", label: "Liquid" },
  { value: "satin", label: "Satin" },
  { value: "smoked", label: "Smoked" },
] as const satisfies readonly SettingsOption<MaterialPreset>[];

interface SettingsScreenDefinition {
  readonly id: string;
  readonly label: string;
  readonly summaryKey: SettingsItemKey;
  readonly parent?: string;
  readonly footer: string;
  readonly resetLabel: string;
  readonly confirmResetMessage?: string;
  readonly hideResetWhenPristine?: boolean;
}

const SCREEN_DEFINITIONS = [
  {
    id: "display",
    label: "Display",
    summaryKey: "density",
    footer: "Spacing, text size, corners and market colors.",
    resetLabel: "Reset display",
    confirmResetMessage: "Spacing, text size, corners and market colors return to their defaults.",
    hideResetWhenPristine: true,
  },
  {
    id: "material",
    label: "Material",
    summaryKey: "materialPreset",
    footer: "Preset reshapes every surface; open a group to fine-tune it.",
    resetLabel: "Reset material",
  },
  {
    id: "material-surface",
    label: "Material surface",
    summaryKey: "materialAlpha",
    parent: "material",
    footer: "Fill, blur, saturation, tint and the scrim behind overlays.",
    resetLabel: "Reset surface",
  },
  {
    id: "material-optics",
    label: "Material optics",
    summaryKey: "materialSpecular",
    parent: "material",
    footer: "Specular, refraction, edge and sheen of every surface.",
    resetLabel: "Reset optics",
  },
  {
    id: "lighting",
    label: "Lighting",
    summaryKey: "sunAzimuth",
    parent: "material",
    footer: "Sun bearing, height, ambient wash and film grain.",
    resetLabel: "Reset lighting",
  },
] as const satisfies readonly SettingsScreenDefinition[];

export type SettingsScreenId = (typeof SCREEN_DEFINITIONS)[number]["id"];

interface SettingsInterfaceGroupDefinition {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
}

const INTERFACE_GROUP_DEFINITIONS = [
  { id: "theme", title: "Theme" },
  {
    id: "layout",
    title: "Layout",
    description: "Spacing, text size, corners and light behavior.",
  },
  {
    id: "material",
    title: "Material",
    description: "Preset, material fill, backdrop blur, rim light and the scrim behind overlays.",
  },
  {
    id: "lighting",
    title: "Lighting",
    description: "Ambient light and film grain behind the interface.",
  },
  {
    id: "data",
    title: "Data",
    description: "How gains and losses are colored.",
  },
] as const satisfies readonly SettingsInterfaceGroupDefinition[];

type InterfaceGroupId = (typeof INTERFACE_GROUP_DEFINITIONS)[number]["id"];

export interface SettingsChoiceItem<F extends SettingsChoiceField = SettingsChoiceField> {
  readonly id: string;
  readonly type: "choice";
  readonly label: string;
  readonly desktopLabel?: string;
  readonly hint: string;
  readonly field: F;
  readonly control: SettingsChoiceControl;
  readonly defaultValue: SettingsChoiceValues[F];
  readonly options: readonly SettingsOption<SettingsChoiceValues[F]>[];
}

export interface SettingsSliderItem<F extends SettingsSliderField = SettingsSliderField> {
  readonly id: string;
  readonly type: "slider";
  readonly label: string;
  readonly desktopLabel?: string;
  readonly hint: string;
  readonly field: F;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly decimals: number;
  readonly unit: string;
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
}

export interface SettingsScreen {
  readonly id: SettingsScreenId;
  readonly label: string;
  readonly summaryItemId: string;
  readonly parent?: SettingsScreenId;
  readonly group: SettingsGroup;
  readonly resetLabel: string;
  readonly confirmResetMessage?: string;
  readonly hideResetWhenPristine?: boolean;
}

interface SettingsInterfaceGroup {
  readonly id: InterfaceGroupId;
  readonly title: string;
  readonly description: string;
  readonly items: readonly SettingsItem[];
}

export type SettingsSnapshot = {
  readonly [K in SettingsChoiceField]: SettingsChoiceValues[K];
};

type AppearanceSnapshot = {
  readonly [K in Exclude<SettingsChoiceField, "theme">]: SettingsChoiceValues[K];
};

interface DefinitionBase {
  readonly id: string;
  readonly label: string;
  readonly desktopLabel?: string;
  readonly screens?: readonly SettingsScreenId[];
  readonly group?: InterfaceGroupId;
}

interface ChoiceDefinition<
  F extends SettingsChoiceField = SettingsChoiceField,
> extends DefinitionBase {
  readonly type: "choice";
  readonly hint: string;
  readonly field: F;
  readonly source: "app" | "appearance";
  readonly defaultValue: SettingsChoiceValues[F];
  readonly options: readonly SettingsOption<SettingsChoiceValues[F]>[];
  readonly control?: SettingsChoiceControl;
}

interface SliderDefinition<
  F extends SettingsSliderField = SettingsSliderField,
> extends DefinitionBase {
  readonly type: "slider";
  readonly hint: string;
  readonly field: F;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly decimals: number;
  readonly unit: string;
}

interface LinkDefinition<K extends SettingsLinkKey = SettingsLinkKey> extends DefinitionBase {
  readonly type: "link";
  readonly key: K;
  readonly target: SettingsScreenId;
  readonly detail: string;
}

type SettingsDefinition = ChoiceDefinition | SliderDefinition | LinkDefinition;

const SETTINGS_DEFINITIONS: readonly SettingsDefinition[] = [
  {
    type: "choice",
    id: "theme",
    label: "Theme",
    hint: "Color mode for this device.",
    field: "theme",
    source: "app",
    defaultValue: "system",
    options: THEME_CHOICES,
    group: "theme",
  },
  {
    type: "choice",
    id: "density",
    label: "Density",
    hint: "Spacing between elements.",
    field: "density",
    source: "appearance",
    defaultValue: DEFAULT_APPEARANCE.density,
    options: DENSITY_OPTIONS,
    screens: ["display"],
    group: "layout",
  },
  {
    type: "choice",
    id: "ui-scale",
    label: "Text size",
    hint: "Base scale for all text.",
    field: "uiScale",
    source: "appearance",
    defaultValue: DEFAULT_APPEARANCE.uiScale,
    options: UI_SCALE_OPTIONS,
    control: "scale",
    screens: ["display"],
    group: "layout",
  },
  {
    type: "choice",
    id: "radius",
    label: "Corners",
    hint: "Roundness of panels and controls.",
    field: "radius",
    source: "appearance",
    defaultValue: DEFAULT_APPEARANCE.radius,
    options: RADIUS_OPTIONS,
    screens: ["display"],
    group: "layout",
  },
  {
    type: "choice",
    id: "market-colors",
    label: "Market colors",
    hint: "Gain and loss palette.",
    field: "marketColors",
    source: "appearance",
    defaultValue: DEFAULT_APPEARANCE.marketColors,
    options: MARKET_COLORS_OPTIONS,
    control: "menu",
    screens: ["display"],
    group: "data",
  },
  {
    type: "choice",
    id: "light-motion",
    label: "Light motion",
    hint: "Sun and rim parallax that follow the pointer.",
    field: "lightMotion",
    source: "appearance",
    defaultValue: DEFAULT_APPEARANCE.lightMotion,
    options: LIGHT_MOTION_OPTIONS,
    screens: ["material"],
    group: "layout",
  },
  {
    type: "choice",
    id: "material-preset",
    label: "Material preset",
    desktopLabel: "Preset",
    hint: "Material recipe for every surface; sliders below fine-tune it.",
    field: "materialPreset",
    source: "appearance",
    defaultValue: DEFAULT_APPEARANCE.materialPreset,
    options: MATERIAL_PRESET_OPTIONS,
    control: "menu",
    screens: ["material"],
    group: "material",
  },
  {
    type: "slider",
    id: "material-alpha",
    label: "Fill alpha",
    hint: "Opacity of material fills; higher is more solid.",
    field: "materialAlpha",
    ...MATERIAL_SPEC.materialAlpha,
    step: 0.01,
    decimals: 2,
    unit: "",
    screens: ["material-surface"],
    group: "material",
  },
  {
    type: "slider",
    id: "material-blur",
    label: "Blur",
    hint: "Backdrop blur behind panels and overlays.",
    field: "materialBlur",
    ...MATERIAL_SPEC.materialBlur,
    step: 1,
    decimals: 0,
    unit: "px",
    screens: ["material-surface"],
    group: "material",
  },
  {
    type: "slider",
    id: "material-saturation",
    label: "Saturation",
    hint: "Backdrop color intensity through the material.",
    field: "materialSaturation",
    ...MATERIAL_SPEC.materialSaturation,
    step: 0.01,
    decimals: 2,
    unit: "×",
    screens: ["material-surface"],
    group: "material",
  },
  {
    type: "slider",
    id: "material-tint",
    label: "Tint",
    hint: "Color wash mixed into the material fill.",
    field: "materialTint",
    ...MATERIAL_SPEC.materialTint,
    step: 0.01,
    decimals: 2,
    unit: "",
    screens: ["material-surface"],
    group: "material",
  },
  {
    type: "slider",
    id: "material-specular",
    label: "Specular",
    hint: "Brightness of the specular highlight.",
    field: "materialSpecular",
    ...MATERIAL_SPEC.materialSpecular,
    step: 0.01,
    decimals: 2,
    unit: "",
    screens: ["material-optics"],
    group: "material",
  },
  {
    type: "slider",
    id: "material-refraction",
    label: "Refraction",
    hint: "Light bending at the material edge.",
    field: "materialRefraction",
    ...MATERIAL_SPEC.materialRefraction,
    step: 0.01,
    decimals: 2,
    unit: "",
    screens: ["material-optics"],
    group: "material",
  },
  {
    type: "slider",
    id: "material-edge",
    label: "Edge",
    hint: "Rim and bevel definition around surfaces.",
    field: "materialEdge",
    ...MATERIAL_SPEC.materialEdge,
    step: 0.01,
    decimals: 2,
    unit: "",
    screens: ["material-optics"],
    group: "material",
  },
  {
    type: "slider",
    id: "material-sheen",
    label: "Sheen",
    hint: "Specular sheen across the material.",
    field: "materialSheen",
    ...MATERIAL_SPEC.materialSheen,
    step: 0.01,
    decimals: 2,
    unit: "",
    screens: ["material-optics"],
    group: "material",
  },
  {
    type: "slider",
    id: "material-scrim",
    label: "Scrim",
    hint: "Dimming behind dialogs and menus.",
    field: "scrim",
    ...MATERIAL_SPEC.scrim,
    step: 0.01,
    decimals: 2,
    unit: "",
    screens: ["material-surface"],
    group: "material",
  },
  {
    type: "slider",
    id: "sun-azimuth",
    label: "Sun azimuth",
    hint: "Bearing of the key light in degrees.",
    field: "sunAzimuth",
    ...SUN_AZIMUTH_SPEC,
    step: 1,
    decimals: 0,
    unit: "°",
    screens: ["lighting"],
    group: "layout",
  },
  {
    type: "slider",
    id: "sun-elevation",
    label: "Sun elevation",
    hint: "Height of the key light above the horizon.",
    field: "sunElevation",
    ...SUN_ELEVATION_SPEC,
    step: 1,
    decimals: 0,
    unit: "°",
    screens: ["lighting"],
    group: "layout",
  },
  {
    type: "slider",
    id: "ambient-intensity",
    label: "Ambient",
    desktopLabel: "Ambient intensity",
    hint: "Strength of the colored wash behind the interface.",
    field: "ambientIntensity",
    ...AMBIENT_SPEC,
    step: 0.01,
    decimals: 2,
    unit: "",
    screens: ["lighting"],
    group: "lighting",
  },
  {
    type: "slider",
    id: "light-noise",
    label: "Grain",
    desktopLabel: "Noise",
    hint: "Film grain layered over the backdrop.",
    field: "noise",
    ...NOISE_SPEC,
    step: 0.01,
    decimals: 2,
    unit: "",
    screens: ["lighting"],
    group: "lighting",
  },
  {
    type: "link",
    key: "surfaceLink",
    id: "open-material-surface",
    label: "Surface",
    target: "material-surface",
    detail: "5 sliders",
    screens: ["material"],
  },
  {
    type: "link",
    key: "opticsLink",
    id: "open-material-optics",
    label: "Optics",
    target: "material-optics",
    detail: "4 sliders",
    screens: ["material"],
  },
  {
    type: "link",
    key: "lightingLink",
    id: "open-lighting",
    label: "Lighting",
    target: "lighting",
    detail: "4 sliders",
    screens: ["material"],
  },
] as const satisfies readonly SettingsDefinition[];

type SettingsItems = {
  readonly [K in SettingsItemKey]: K extends SettingsChoiceField
    ? SettingsChoiceItem<K>
    : K extends SettingsSliderField
      ? SettingsSliderItem<K>
      : SettingsLinkItem;
};

function definitionKey(definition: SettingsDefinition): SettingsItemKey {
  return definition.type === "link" ? definition.key : definition.field;
}

function choiceItem<F extends SettingsChoiceField>(
  definition: ChoiceDefinition<F>,
): SettingsChoiceItem<F> {
  return {
    id: definition.id,
    type: "choice",
    label: definition.label,
    ...(definition.desktopLabel === undefined ? {} : { desktopLabel: definition.desktopLabel }),
    hint: definition.hint,
    field: definition.field,
    control: definition.control ?? "segmented",
    defaultValue: definition.defaultValue,
    options: definition.options,
  };
}

function sliderItem<F extends SettingsSliderField>(
  definition: SliderDefinition<F>,
): SettingsSliderItem<F> {
  return {
    id: definition.id,
    type: "slider",
    label: definition.label,
    ...(definition.desktopLabel === undefined ? {} : { desktopLabel: definition.desktopLabel }),
    hint: definition.hint,
    field: definition.field,
    min: definition.min,
    max: definition.max,
    step: definition.step,
    decimals: definition.decimals,
    unit: definition.unit,
  };
}

function linkItem(definition: LinkDefinition): SettingsLinkItem {
  return {
    id: definition.id,
    type: "link",
    label: definition.label,
    target: definition.target,
    detail: definition.detail,
  };
}

function requireChoiceDefinition<F extends SettingsChoiceField>(field: F): ChoiceDefinition<F> {
  const definition = SETTINGS_DEFINITIONS.find(
    (candidate): candidate is ChoiceDefinition<F> =>
      candidate.type === "choice" && candidate.field === field,
  );
  if (definition === undefined) throw new Error(`Missing settings choice definition: ${field}`);
  return definition;
}

function requireSliderDefinition<F extends SettingsSliderField>(field: F): SliderDefinition<F> {
  const definition = SETTINGS_DEFINITIONS.find(
    (candidate): candidate is SliderDefinition<F> =>
      candidate.type === "slider" && candidate.field === field,
  );
  if (definition === undefined) throw new Error(`Missing settings slider definition: ${field}`);
  return definition;
}

function requireLinkDefinition<K extends SettingsLinkKey>(key: K): LinkDefinition<K> {
  const definition = SETTINGS_DEFINITIONS.find(
    (candidate): candidate is LinkDefinition<K> =>
      candidate.type === "link" && candidate.key === key,
  );
  if (definition === undefined) throw new Error(`Missing settings link definition: ${key}`);
  return definition;
}

export const SETTINGS_ITEMS: SettingsItems = {
  theme: choiceItem(requireChoiceDefinition("theme")),
  density: choiceItem(requireChoiceDefinition("density")),
  uiScale: choiceItem(requireChoiceDefinition("uiScale")),
  radius: choiceItem(requireChoiceDefinition("radius")),
  marketColors: choiceItem(requireChoiceDefinition("marketColors")),
  lightMotion: choiceItem(requireChoiceDefinition("lightMotion")),
  materialPreset: choiceItem(requireChoiceDefinition("materialPreset")),
  materialAlpha: sliderItem(requireSliderDefinition("materialAlpha")),
  materialBlur: sliderItem(requireSliderDefinition("materialBlur")),
  materialSaturation: sliderItem(requireSliderDefinition("materialSaturation")),
  materialTint: sliderItem(requireSliderDefinition("materialTint")),
  materialSpecular: sliderItem(requireSliderDefinition("materialSpecular")),
  materialRefraction: sliderItem(requireSliderDefinition("materialRefraction")),
  materialEdge: sliderItem(requireSliderDefinition("materialEdge")),
  materialSheen: sliderItem(requireSliderDefinition("materialSheen")),
  scrim: sliderItem(requireSliderDefinition("scrim")),
  sunAzimuth: sliderItem(requireSliderDefinition("sunAzimuth")),
  sunElevation: sliderItem(requireSliderDefinition("sunElevation")),
  ambientIntensity: sliderItem(requireSliderDefinition("ambientIntensity")),
  noise: sliderItem(requireSliderDefinition("noise")),
  surfaceLink: linkItem(requireLinkDefinition("surfaceLink")),
  opticsLink: linkItem(requireLinkDefinition("opticsLink")),
  lightingLink: linkItem(requireLinkDefinition("lightingLink")),
};

function itemFor(definition: SettingsDefinition): SettingsItem {
  return SETTINGS_ITEMS[definitionKey(definition)];
}

function itemsForScreen(screenId: SettingsScreenId): readonly SettingsItem[] {
  return SETTINGS_DEFINITIONS.filter(
    (definition) => definition.screens?.includes(screenId) === true,
  ).map((definition) => itemFor(definition));
}

function buildScreen(definition: (typeof SCREEN_DEFINITIONS)[number]): SettingsScreen {
  const parent = "parent" in definition ? definition.parent : undefined;
  const confirmResetMessage =
    "confirmResetMessage" in definition ? definition.confirmResetMessage : undefined;
  const hideResetWhenPristine =
    "hideResetWhenPristine" in definition ? definition.hideResetWhenPristine : undefined;
  return {
    id: definition.id,
    label: definition.label,
    summaryItemId: SETTINGS_ITEMS[definition.summaryKey].id,
    ...(parent === undefined ? {} : { parent }),
    group: {
      footer: definition.footer,
      items: itemsForScreen(definition.id),
    },
    resetLabel: definition.resetLabel,
    ...(confirmResetMessage === undefined ? {} : { confirmResetMessage }),
    ...(hideResetWhenPristine === undefined ? {} : { hideResetWhenPristine }),
  };
}

export const SETTINGS_ALL_SCREENS: readonly SettingsScreen[] = SCREEN_DEFINITIONS.map(
  (definition) => buildScreen(definition),
);

export const SETTINGS_SCREENS: readonly SettingsScreen[] = SETTINGS_ALL_SCREENS.filter(
  (screen) => screen.parent === undefined,
);

function buildInterfaceGroup(id: InterfaceGroupId): SettingsInterfaceGroup {
  const definition = INTERFACE_GROUP_DEFINITIONS.find((candidate) => candidate.id === id);
  if (definition === undefined) throw new Error(`Missing interface group definition: ${id}`);
  const items = SETTINGS_DEFINITIONS.filter((item) => item.group === id).map((item) =>
    itemFor(item),
  );
  const first = items[0];
  const description =
    "description" in definition
      ? definition.description
      : first !== undefined && "hint" in first
        ? first.hint
        : "";
  return { id, title: definition.title, description, items };
}

export const INTERFACE_GROUPS: Record<InterfaceGroupId, SettingsInterfaceGroup> = {
  theme: buildInterfaceGroup("theme"),
  layout: buildInterfaceGroup("layout"),
  material: buildInterfaceGroup("material"),
  lighting: buildInterfaceGroup("lighting"),
  data: buildInterfaceGroup("data"),
};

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

function currentLabel(item: SettingsChoiceItem, snapshot: SettingsSnapshot): string {
  const value = snapshot[item.field];
  const option = item.options.find((candidate) => candidate.value === value);
  return option?.label ?? `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}

export function screenValue(screen: SettingsScreen, snapshot: SettingsSnapshot): string {
  const item = screen.group.items.find((candidate) => candidate.id === screen.summaryItemId);
  return item?.type === "choice" ? currentLabel(item, snapshot) : "";
}

export function isSettingsScreenPristine(
  screen: SettingsScreen,
  snapshot: SettingsSnapshot,
): boolean {
  return screen.group.items.every((item) =>
    item.type === "choice" ? snapshot[item.field] === item.defaultValue : true,
  );
}

export function deriveSettingsSnapshot(
  app: { readonly theme: ThemePreference },
  appearance: AppearanceSnapshot,
): SettingsSnapshot {
  return {
    theme: app.theme,
    density: appearance.density,
    uiScale: appearance.uiScale,
    radius: appearance.radius,
    marketColors: appearance.marketColors,
    lightMotion: appearance.lightMotion,
    materialPreset: appearance.materialPreset,
  };
}

const SCREEN_IDS: readonly SettingsScreenId[] = SETTINGS_ALL_SCREENS.map((screen) => screen.id);

export function isSettingsScreenId(value: string | null): value is SettingsScreenId {
  return SCREEN_IDS.some((id) => id === value);
}
