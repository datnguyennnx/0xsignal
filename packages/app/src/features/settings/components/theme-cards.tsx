import type { ReactNode } from "react";
import { cn } from "cn";

import type { ThemeMode, ThemePreference } from "@/lib/apply-theme";
import { SELECTED_CARD_CLASS } from "@/lib/state-classes";
import { useAppStore } from "@/stores/use-app-store";
import { THEME_CHOICES } from "@/features/settings/settings-definitions";

interface PreviewSkeletonProps {
  tone: ThemeMode;
}

const PreviewSkeleton = ({ tone }: PreviewSkeletonProps) => {
  const dark = tone === "dark";
  return (
    <div
      aria-hidden="true"
      data-preview-tone={tone}
      className={cn(
        "flex h-full w-full flex-col gap-1 p-2",
        dark ? "dark bg-neutral-900" : "light bg-white",
      )}
    >
      <span
        data-preview-block="header"
        className={cn("h-1.5 w-1/3 rounded-full", dark ? "bg-neutral-600" : "bg-neutral-300")}
      />
      <span
        data-preview-block="panel"
        className={cn("min-h-0 flex-1 rounded-sm", dark ? "bg-neutral-800" : "bg-neutral-100")}
      />
      <span data-preview-block="accent" className="h-1 w-1/2 rounded-full bg-(--accent-ink)" />
      <span
        data-preview-block="row"
        className={cn("h-1 w-full rounded-full", dark ? "bg-neutral-700" : "bg-neutral-200")}
      />
      <span
        data-preview-block="row"
        className={cn("h-1 w-2/3 rounded-full", dark ? "bg-neutral-700" : "bg-neutral-200")}
      />
    </div>
  );
};

interface ThemeCardProps {
  value: ThemePreference;
  label: string;
  theme: ThemePreference;
  handleThemeChange: (newTheme: ThemePreference) => void;
  children: ReactNode;
}

const ThemeCard = ({ value, label, theme, handleThemeChange, children }: ThemeCardProps) => {
  const checked = theme === value;
  return (
    <label className="group flex min-w-0 cursor-pointer flex-col items-center gap-field text-center">
      <input
        type="radio"
        name="theme"
        value={value}
        checked={checked}
        onChange={() => {
          handleThemeChange(value);
        }}
        className="peer sr-only"
      />
      <div
        data-theme-card={value}
        data-selected={checked ? "true" : undefined}
        className={cn(
          "focus-peer relative aspect-[16/10] w-full overflow-hidden rounded-panel transition-[background-color,box-shadow,transform] duration-(--dur-fast) ease-standard",
          checked
            ? SELECTED_CARD_CLASS
            : "bg-(--option-card-bg) shadow-(--shadow-e1) hover:bg-(--control-hover-bg) hover:shadow-(--shadow-e2)",
        )}
      >
        {children}
      </div>
      <span
        className={cn(
          "max-w-full truncate type-label font-semibold text-muted-foreground transition-colors group-hover:text-foreground",
          checked && "text-foreground",
        )}
      >
        {label}
      </span>
    </label>
  );
};

export function ThemeCards() {
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="grid w-full max-w-(--theme-card-max) grid-cols-3 gap-inline"
    >
      {THEME_CHOICES.map((option) => (
        <ThemeCard
          key={option.value}
          value={option.value}
          label={option.label}
          theme={theme}
          handleThemeChange={setTheme}
        >
          {option.preview === "split" ? (
            <div className="flex h-full w-full">
              <div className="h-full w-1/2">
                <PreviewSkeleton tone="light" />
              </div>
              <div className="h-full w-1/2">
                <PreviewSkeleton tone="dark" />
              </div>
            </div>
          ) : (
            <PreviewSkeleton tone={option.preview} />
          )}
        </ThemeCard>
      ))}
    </div>
  );
}
