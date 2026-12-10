import type { ReactNode } from "react";
import { cn } from "cn";

import { Surface } from "@/components/surface/surface";

interface SettingsSectionProps {
  className?: string;
  children: ReactNode;
}

export function SettingsSection({ className, children }: SettingsSectionProps) {
  return (
    <section
      data-slot="settings-section"
      className={cn(
        "scroll-edge-scope relative isolate flex max-h-full w-full min-w-0 flex-col",
        className,
      )}
    >
      <Surface
        surfaceRole="card"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
      />
      <div
        data-slot="settings-panel"
        className="scroll-edge-panel relative isolate flex min-h-0 flex-1 flex-col overflow-clip rounded-panel"
      >
        <div
          data-slot="settings-scroll"
          className="scroll-edge-fade flex min-h-0 flex-1 flex-col gap-section overflow-y-auto rounded-none p-(--settings-pane-pad)"
        >
          {children}
        </div>
      </div>
    </section>
  );
}
