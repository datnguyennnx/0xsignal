import type { ReactNode } from "react";
import { Link } from "react-router";
import type { LucideIcon } from "lucide-react";
import { cn } from "cn";

import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { useLightRef } from "@/lib/light/use-light-ref";

type MobileGlassIconButtonSize = "primary" | "secondary";
type MobileGlassIconButtonSurface = "glass" | "flat";

interface MobileGlassIconButtonProps {
  readonly label: string;
  readonly icon: LucideIcon;
  readonly size?: MobileGlassIconButtonSize | undefined;
  readonly surface?: MobileGlassIconButtonSurface | undefined;
  readonly pressed?: boolean | undefined;
  readonly filled?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly onClick?: (() => void) | undefined;
  readonly to?: string | undefined;
  readonly badge?: ReactNode | undefined;
  readonly testId?: string | undefined;
}

const GLASS_SURFACE = surfaceAttrs({ role: "control" });

function buttonClass(size: MobileGlassIconButtonSize, pressed: boolean | undefined): string {
  return cn(
    "relative box-border inline-flex shrink-0 items-center justify-center rounded-full p-0",
    "min-h-0 min-w-0 hit-area [--hit-min:44px]",
    "focus-ring press motion-control [--press-scale:0.96]",
    "text-muted-foreground hover:text-foreground active:bg-(--state-hover-fill) active:text-foreground",
    "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-(--state-disabled-opacity)",
    size === "primary"
      ? "size-[40px] max-h-[40px] max-w-[40px] [--ctl-h:40px]"
      : "size-[36px] max-h-[36px] max-w-[36px] [--ctl-h:36px]",
    pressed === true ? "bg-(--state-selected-fill) text-brand" : undefined,
  );
}

export function MobileGlassIconButton({
  label,
  icon,
  size = "secondary",
  surface = "glass",
  pressed,
  filled = false,
  disabled = false,
  onClick,
  to,
  badge,
  testId,
}: MobileGlassIconButtonProps) {
  const lightRef = useLightRef();
  const Icon = icon;
  const glass = surface === "glass";
  const glassProps = glass ? { ...GLASS_SURFACE, "data-shape": "circle" } : {};
  const className = buttonClass(size, pressed);
  const glyph = (
    <>
      <Icon
        aria-hidden="true"
        className="size-[18px]"
        strokeWidth={1.75}
        fill={filled ? "currentColor" : "none"}
      />
      {badge}
    </>
  );

  if (to !== undefined) {
    return (
      <Link
        {...glassProps}
        ref={glass ? lightRef : undefined}
        to={to}
        aria-label={label}
        data-mobile-icon-button={size}
        data-mobile-icon-surface={surface}
        data-testid={testId}
        className={className}
      >
        {glyph}
      </Link>
    );
  }

  return (
    <button
      {...glassProps}
      ref={glass ? lightRef : undefined}
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      data-mobile-icon-button={size}
      data-mobile-icon-surface={surface}
      data-testid={testId}
      className={className}
    >
      {glyph}
    </button>
  );
}
