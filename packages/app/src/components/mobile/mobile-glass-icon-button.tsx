import type { ReactNode } from "react";
import { Link } from "react-router";
import type { LucideIcon } from "lucide-react";
import { cn } from "cn";

import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { useLightRef } from "@/lib/light/use-light-ref";

type MobileGlassIconButtonSize = "primary" | "secondary";

interface MobileGlassIconButtonProps {
  readonly label: string;
  readonly icon: LucideIcon;
  readonly size?: MobileGlassIconButtonSize | undefined;
  readonly pressed?: boolean | undefined;
  readonly filled?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly onClick?: (() => void) | undefined;
  readonly to?: string | undefined;
  readonly badge?: ReactNode | undefined;
  readonly testId?: string | undefined;
  readonly className?: string | undefined;
  readonly iconClassName?: string | undefined;
}

/* Standalone icons ride the pill glass; the paint comes from the role, never from a caller. */
const GLASS_SURFACE = surfaceAttrs({ role: "pill" });

/* One icon box for the mobile chrome: a 36px pill sitting in a 44px target. A control that paints
   its own surface reuses these instead of declaring a second geometry. */
export const MOBILE_ICON_BOX_CLASS =
  "relative box-border inline-flex size-[36px] max-h-[36px] max-w-[36px] min-h-0 min-w-0 shrink-0 items-center justify-center rounded-full p-0 [--ctl-h:36px]";
export const MOBILE_ICON_HIT_CLASS = "hit-area [--hit-min:44px]";
export const MOBILE_ICON_GLYPH_CLASS = "size-[18px]";

function buttonClass(pressed: boolean | undefined): string {
  return cn(
    MOBILE_ICON_BOX_CLASS,
    MOBILE_ICON_HIT_CLASS,
    "focus-ring press motion-control [--press-scale:0.96]",
    "text-muted-foreground hover:text-foreground active:text-foreground",
    "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-(--state-disabled-opacity)",
    pressed === true ? "bg-(--state-selected-fill) text-brand" : undefined,
  );
}

export function MobileGlassIconButton({
  label,
  icon,
  size = "secondary",
  pressed,
  filled = false,
  disabled = false,
  onClick,
  to,
  badge,
  testId,
  className: classNameProp,
  iconClassName,
}: MobileGlassIconButtonProps) {
  const lightRef = useLightRef();
  const Icon = icon;
  const className = cn(buttonClass(pressed), classNameProp);
  const glyph = (
    <>
      <Icon
        aria-hidden="true"
        className={cn(MOBILE_ICON_GLYPH_CLASS, iconClassName)}
        strokeWidth={1.75}
        fill={filled ? "currentColor" : "none"}
      />
      {badge}
    </>
  );

  if (to !== undefined) {
    return (
      <Link
        {...GLASS_SURFACE}
        data-shape="circle"
        ref={lightRef}
        to={to}
        aria-label={label}
        data-mobile-icon-button={size}
        data-mobile-icon-surface="glass"
        data-testid={testId}
        className={className}
      >
        {glyph}
      </Link>
    );
  }

  return (
    <button
      {...GLASS_SURFACE}
      data-shape="circle"
      ref={lightRef}
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      data-mobile-icon-button={size}
      data-mobile-icon-surface="glass"
      data-testid={testId}
      className={className}
    >
      {glyph}
    </button>
  );
}
