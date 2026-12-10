export type SettingsTab = "interface";

export const SETTINGS_NAV_ITEMS: ReadonlyArray<{
  value: SettingsTab;
  label: string;
}> = [{ value: "interface", label: "Interface" }];

export function isSettingsTab(value: unknown): value is SettingsTab {
  return SETTINGS_NAV_ITEMS.some((item) => item.value === value);
}
