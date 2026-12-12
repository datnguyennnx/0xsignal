import { Check } from "lucide-react";
import { cn } from "cn";

import type { SettingsChoiceItem } from "@/features/settings/settings-schema";

interface MobileThemeCardsProps {
  readonly item: SettingsChoiceItem;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

function PreviewSkeleton({
  dark,
  className,
}: {
  readonly dark: boolean;
  readonly className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("flex flex-col gap-1 p-1.5", dark ? "bg-neutral-900" : "bg-white", className)}
    >
      <span className={cn("h-1 w-1/3 rounded-full", dark ? "bg-neutral-600" : "bg-neutral-300")} />
      <span
        className={cn(
          "min-h-0 flex-1 rounded-[0.25rem]",
          dark ? "bg-neutral-800" : "bg-neutral-100",
        )}
      />
      <span className={cn("h-1 w-2/3 rounded-full", dark ? "bg-neutral-700" : "bg-neutral-200")} />
    </span>
  );
}

function ThemeThumb({ value }: { readonly value: string }) {
  if (value === "system") {
    return (
      <span
        aria-hidden="true"
        data-preview-tone="system"
        className="flex aspect-[16/10] w-full overflow-hidden rounded-[0.75rem]"
      >
        <PreviewSkeleton dark={false} className="w-1/2" />
        <PreviewSkeleton dark className="w-1/2" />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      data-preview-tone={value}
      className="flex aspect-[16/10] w-full overflow-hidden rounded-[0.75rem]"
    >
      <PreviewSkeleton dark={value === "dark"} className="h-full w-full" />
    </span>
  );
}

export function MobileThemeCards({ item, value, onChange }: MobileThemeCardsProps) {
  return (
    <div
      role="radiogroup"
      aria-label={item.label}
      data-slot="mobile-settings-theme"
      className="grid grid-cols-3 gap-2 p-[0.75rem]"
    >
      {item.options.map((option) => {
        const checked = option.value === value;
        return (
          <label key={option.value} className="flex cursor-pointer flex-col items-center gap-1.5">
            <input
              type="radio"
              name="mobile-theme"
              value={option.value}
              checked={checked}
              onChange={() => {
                onChange(option.value);
              }}
              className="peer sr-only"
            />
            <span
              data-theme-card={option.value}
              data-selected={checked ? "true" : undefined}
              className={cn(
                "focus-peer relative block w-full overflow-hidden rounded-[0.75rem]",
                checked
                  ? "outline-2 outline-offset-2 outline-(--selected-ink)"
                  : "ring-1 ring-border/40 ring-inset",
              )}
            >
              <ThemeThumb value={option.value} />
              {checked ? (
                <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-foreground text-background">
                  <Check aria-hidden="true" className="size-3" strokeWidth={3} />
                </span>
              ) : null}
            </span>
            <span
              className={cn(
                "text-[0.8125rem]",
                checked ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {option.label}
            </span>
          </label>
        );
      })}
    </div>
  );
}
