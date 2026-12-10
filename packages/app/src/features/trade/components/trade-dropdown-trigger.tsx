import type { ComponentProps } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { splitDisplaySymbol } from "../utils/display-symbol";

const LOGO_SLOT_CLASS = "size-[calc(var(--text-title-lg)*1.2)] shrink-0";
const LABEL_SLOT_CLASS = "flex items-baseline";
const LABEL_TEXT_CLASS =
  "text-(length:--text-title-lg) leading-(--line-height-title-lg) font-bold text-foreground tabular-nums";

type TriggerButtonProps = Omit<ComponentProps<typeof Button>, "children" | "variant" | "size">;

interface TradeDropdownTriggerProps extends TriggerButtonProps {
  displayLabel: string;
  displaySymbol?: string | undefined;
  logoUrl?: string | undefined;
  onPrefetch?: (() => void) | undefined;
}

export function TradeDropdownTrigger({
  displayLabel,
  displaySymbol,
  logoUrl,
  onPrefetch,
  className,
  ...triggerProps
}: TradeDropdownTriggerProps) {
  const symbolParts =
    displaySymbol !== undefined && displaySymbol !== "" ? splitDisplaySymbol(displaySymbol) : null;

  return (
    <Button
      type="button"
      variant="ghost"
      size="md"
      {...triggerProps}
      className={cn(
        "flex h-(--control-h) min-w-24 items-center px-(--space-3) cursor-pointer transition-colors hover:bg-(--state-hover-fill)",
        className,
      )}
      onMouseEnter={onPrefetch}
      onFocus={onPrefetch}
      aria-label={`Select market, current ${displayLabel}`}
    >
      {logoUrl !== undefined && logoUrl !== "" ? (
        <img
          src={logoUrl}
          alt=""
          className={cn(LOGO_SLOT_CLASS, "rounded-full")}
          loading="eager"
          decoding="async"
        />
      ) : (
        <span aria-hidden="true" className={cn(LOGO_SLOT_CLASS, "rounded-full bg-muted/60")} />
      )}
      <span className={LABEL_SLOT_CLASS}>
        {symbolParts === null ? (
          <span className={LABEL_TEXT_CLASS}>{displayLabel}</span>
        ) : (
          <>
            <span className={LABEL_TEXT_CLASS}>{symbolParts.base}</span>
            {symbolParts.quote !== "" && (
              <span className={LABEL_TEXT_CLASS}>-{symbolParts.quote}</span>
            )}
          </>
        )}
      </span>
      <ChevronDown
        className={cn(
          "size-icon text-muted-foreground transition-transform shrink-0",
          triggerProps["aria-expanded"] === true || triggerProps["aria-expanded"] === "true"
            ? "rotate-180"
            : undefined,
        )}
      />
    </Button>
  );
}
