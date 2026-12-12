import type { SettingsSnapshot } from "@/features/settings/settings-schema";
import { useAppearanceStore } from "@/stores/use-appearance-store";
import { useAppStore } from "@/stores/use-app-store";

export function useSettingsSnapshot(): SettingsSnapshot {
  const theme = useAppStore((state) => state.theme);
  const density = useAppearanceStore((state) => state.density);
  const uiScale = useAppearanceStore((state) => state.uiScale);
  const radius = useAppearanceStore((state) => state.radius);
  const marketColors = useAppearanceStore((state) => state.marketColors);
  const lightMotion = useAppearanceStore((state) => state.lightMotion);
  const materialPreset = useAppearanceStore((state) => state.materialPreset);

  return { theme, density, uiScale, radius, marketColors, lightMotion, materialPreset };
}
