import { Monitor } from "lucide-react";
import { cn } from "cn";
import { useId } from "react";

import { THEME_CHOICES } from "@/features/settings/settings-definitions";
import type { ThemeMode } from "@/lib/apply-theme";
import { useAppStore } from "@/stores/use-app-store";

const TONE_CLASS = {
  bezel: "bg-(--surface-inset)",
  screen: "bg-(--surface-canvas)",
  surface: "bg-(--surface-elevated)",
  softInk: "bg-(--text-secondary)",
  accent: "bg-(--accent-ink)",
} as const;

/** Palette-locked phone frame: one title line, one content panel, one accent
 * action and a tab-bar hint. Enough to read as an app, nothing more. */
function MiniPhone({ tone }: { readonly tone: ThemeMode }) {
  return (
    <span
      aria-hidden="true"
      data-preview-tone={tone}
      data-slot="mobile-theme-preview"
      className={cn(
        tone,
        "flex aspect-[4/3] w-full flex-col overflow-hidden rounded-[calc(var(--radius-panel)-0.25rem)] p-[0.1875rem]",
        TONE_CLASS.bezel,
      )}
    >
      <span
        className={cn(
          "flex min-h-0 flex-1 flex-col gap-1.5 rounded-[calc(var(--radius-panel)-0.1875rem)] p-2",
          TONE_CLASS.screen,
        )}
      >
        <span className={cn("h-[0.1875rem] w-1/3 rounded-full", TONE_CLASS.softInk)} />
        <span className={cn("min-h-0 flex-1 rounded-[0.25rem]", TONE_CLASS.surface)} />
        <span className={cn("h-[0.4375rem] w-2/3 rounded-full", TONE_CLASS.accent)} />
        <span className={cn("h-1 w-full rounded-full", TONE_CLASS.surface)} />
      </span>
    </span>
  );
}

const CARD_CLASS =
  "focus-peer relative block w-full overflow-hidden rounded-panel p-1 transition-[background-color,box-shadow] duration-(--dur-fast) ease-standard";
const CARD_IDLE_CLASS = "group-hover:shadow-(--shadow-e2)";
const CARD_SELECTED_CLASS = "outline-2 outline-offset-2 outline-(--selected-ink)";
const CARD_SELECTED_FILL_CLASS = "bg-(--selected-fill)";

export function ThemeSelector() {
  const headingId = useId();
  const theme = useAppStore((state) => state.theme);
  const systemTheme = useAppStore((state) => state.systemTheme);
  const setTheme = useAppStore((state) => state.setTheme);
  const resolved: ThemeMode = theme === "system" ? systemTheme : theme;

  return (
    <section
      data-slot="mobile-theme-selector"
      aria-labelledby={headingId}
      className="flex flex-col gap-2"
    >
      <h2 id={headingId} className="px-0.5 text-[0.9375rem] font-semibold text-foreground">
        Theme
      </h2>
      <div role="radiogroup" aria-label="Theme" className="grid grid-cols-2 gap-2">
        {THEME_CHOICES.map((option) => {
          const checked = theme === option.value;
          if (option.preview === "split") {
            return (
              <label key={option.value} className="col-span-2 flex cursor-pointer items-center">
                <input
                  type="radio"
                  name="mobile-theme"
                  value={option.value}
                  checked={checked}
                  onChange={() => {
                    setTheme(option.value);
                  }}
                  className="peer sr-only"
                />
                <span
                  data-theme-card={option.value}
                  data-selected={checked ? "true" : undefined}
                  className={cn(
                    "focus-peer flex w-full items-center gap-3 rounded-panel bg-(--surface-base) px-[1rem] py-3 ring-1 ring-border/40 transition-[background-color,box-shadow] duration-(--dur-fast) ease-standard",
                    checked ? CARD_SELECTED_CLASS : "hover:bg-(--control-hover-bg)",
                  )}
                >
                  <Monitor aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span
                      data-slot="mobile-theme-label"
                      className={cn(
                        "block text-[0.875rem] leading-tight text-foreground",
                        checked && "font-semibold",
                      )}
                    >
                      {option.label}
                    </span>
                    <span className="block text-[0.75rem] leading-snug text-muted-foreground">
                      Follows this device · {resolved === "dark" ? "Dark" : "Light"} now
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    data-slot="mobile-theme-system-indicator"
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-full transition-colors duration-(--dur-fast)",
                      checked ? "bg-(--selected-ink)" : "ring-1 ring-border/60 ring-inset",
                    )}
                  >
                    {checked ? (
                      <span
                        data-slot="mobile-theme-system-dot"
                        className="size-2 rounded-full bg-background"
                      />
                    ) : null}
                  </span>
                </span>
              </label>
            );
          }
          return (
            <label
              key={option.value}
              className="group flex min-w-0 cursor-pointer flex-col items-center gap-1.5"
            >
              <input
                type="radio"
                name="mobile-theme"
                value={option.value}
                checked={checked}
                onChange={() => {
                  setTheme(option.value);
                }}
                className="peer sr-only"
              />
              <span
                data-theme-card={option.value}
                data-selected={checked ? "true" : undefined}
                className={cn(
                  CARD_CLASS,
                  checked ? cn(CARD_SELECTED_CLASS, CARD_SELECTED_FILL_CLASS) : CARD_IDLE_CLASS,
                )}
              >
                <MiniPhone tone={option.preview} />
              </span>
              <span
                data-slot="mobile-theme-label"
                className={cn(
                  "text-[0.875rem]",
                  checked ? "font-semibold text-foreground" : "text-muted-foreground",
                )}
              >
                {option.label}
              </span>
            </label>
          );
        })}
      </div>
    </section>
  );
}
