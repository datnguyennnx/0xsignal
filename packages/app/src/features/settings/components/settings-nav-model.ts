export type SettingsTab = "profile" | "api-console" | "interface";

export const SETTINGS_NAV_ITEMS: ReadonlyArray<{
  value: SettingsTab;
  label: string;
}> = [
  { value: "profile", label: "Profile" },
  { value: "api-console", label: "Trading Wallet" },
  { value: "interface", label: "Interface" },
];

export function isSettingsTab(value: unknown): value is SettingsTab {
  return SETTINGS_NAV_ITEMS.some((item) => item.value === value);
}
