import { RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { SegmentedOption } from "@/components/ui/segmented";
import { useAppearanceStore } from "@/stores/use-appearance-store";
import { useAppStore } from "@/stores/use-app-store";
import { useLayoutStore } from "@/stores/use-layout-store";
import type { WallpaperPreset } from "@/lib/appearance";
import { SegmentedField, SettingsGroup } from "./field-kit";
import { DataGroup, LayoutGroup, LightingGroup } from "./interface-layout-groups";
import { MaterialGroup } from "./interface-material-groups";
import { SettingsSection } from "./settings-section";
import { ThemeCards } from "./theme-cards";

const WALLPAPER_SOURCE_OPTIONS: readonly SegmentedOption<WallpaperPreset>[] = [
  { value: "none", label: "None" },
  { value: "sage", label: "Sage" },
];

function WallpaperField() {
  const wallpaperPreset = useAppearanceStore((state) => state.wallpaper.preset);
  const setWallpaper = useAppearanceStore((state) => state.setWallpaper);

  return (
    <SegmentedField
      label="Wallpaper"
      hint="Sage follows the active theme."
      value={wallpaperPreset}
      options={WALLPAPER_SOURCE_OPTIONS}
      onChange={(value) => {
        setWallpaper({ preset: value });
      }}
    />
  );
}

const resetAll = (): void => {
  useAppearanceStore.getState().reset();
  useAppStore.getState().setTheme("system");
  useLayoutStore.getState().resetLayout();
  toast.success("Interface settings reset to defaults");
};

export function InterfaceSettings() {
  return (
    <SettingsSection>
      <header
        data-slot="interface-settings-header"
        className="flex w-full min-w-0 items-center justify-between gap-inline"
      >
        <p className="type-body text-muted-foreground">
          Theme, light and layout for this device. Changes apply instantly.
        </p>
        <Button
          type="button"
          variant="outline"
          size="md"
          className="h-control shrink-0"
          aria-label="Reset all interface settings"
          onClick={resetAll}
        >
          <RotateCcw className="size-icon" />
          <span className="type-label">Reset all</span>
        </Button>
      </header>

      <div
        data-slot="interface-settings-grid"
        className="grid w-full min-w-0 grid-cols-1 items-start gap-section xl:grid-cols-2 xl:gap-x-(--settings-column-gap)"
      >
        <div className="flex min-w-0 flex-col gap-section max-xl:contents">
          <div className="order-1 min-w-0 xl:order-none">
            <SettingsGroup id="theme" title="Theme" description="Color mode and backdrop.">
              <ThemeCards />
              <WallpaperField />
            </SettingsGroup>
          </div>
          <div className="order-2 min-w-0 xl:order-none">
            <LayoutGroup />
          </div>
          <div className="order-4 min-w-0 xl:order-none">
            <LightingGroup />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-section max-xl:contents">
          <div className="order-3 min-w-0 xl:order-none">
            <MaterialGroup />
          </div>
          <div className="order-5 min-w-0 xl:order-none">
            <DataGroup />
          </div>
        </div>
      </div>
    </SettingsSection>
  );
}
