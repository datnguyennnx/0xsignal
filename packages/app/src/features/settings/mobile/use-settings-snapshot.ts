import {
  deriveSettingsSnapshot,
  type SettingsSnapshot,
} from "@/features/settings/settings-definitions";
import { useAppearanceStore } from "@/stores/use-appearance-store";
import { useAppStore } from "@/stores/use-app-store";

export function useSettingsSnapshot(): SettingsSnapshot {
  const theme = useAppStore((state) => state.theme);
  const appearance = useAppearanceStore();
  return deriveSettingsSnapshot({ theme }, appearance);
}
