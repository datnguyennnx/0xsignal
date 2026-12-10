import type { ReactNode } from "react";
import { cn } from "cn";

import { Surface } from "@/components/surface/surface";

/*
 * The card role's stock occlusion edge is a ~10% hairline in light mode, so the
 * card melts into the wallpaper. Raise the role edge token with the recipe's own
 * exit rim: still a role token, still follows the Material edge dial, no border.
 */
const CARD_EDGE = "[--material-regular-edge:inset_0_0_0_1px_var(--material-rim-exit)]";

interface SettingsSectionProps {
  className?: string;
  children: ReactNode;
}

export function SettingsSection({ className, children }: SettingsSectionProps) {
  return (
    <section
      data-slot="settings-section"
      className={cn("relative isolate flex w-full min-w-0 flex-col", className)}
    >
      <Surface
        surfaceRole="card"
        aria-hidden="true"
        className={cn("pointer-events-none absolute inset-0", CARD_EDGE)}
      />
      <div className="relative flex w-full min-w-0 flex-col gap-section p-(--settings-pane-pad)">
        {children}
      </div>
    </section>
  );
}
