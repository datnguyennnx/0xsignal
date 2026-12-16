import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { cn } from "cn";

import {
  MOBILE_ICON_BOX_CLASS,
  MOBILE_ICON_GLYPH_CLASS,
  MOBILE_ICON_HIT_CLASS,
  MobileGlassIconButton,
} from "./mobile-glass-icon-button";

type MobileBackHeaderBack = "plain" | "glass";

interface MobileBackHeaderProps {
  readonly title: ReactNode;
  readonly onBack: () => void;
  readonly back?: MobileBackHeaderBack | undefined;
  readonly backLabel?: string | undefined;
  readonly actions?: ReactNode | undefined;
  readonly className?: string | undefined;
  readonly titleClassName?: string | undefined;
  readonly topBar?: boolean | undefined;
  readonly sticky?: boolean | undefined;
}

/* Position is a per-page decision: a band inside a scrolling frame pins to its scrollport, while a
   full-bleed page lets it scroll away. Vertical padding belongs to the page that owns the notch,
   because a band inside the shell is already inset by it. The bar paints no fill and draws no line:
   a pinned top bar is functional chrome, so it separates from the content scrolling under it with
   the same soft edge as the market header. */
const HEADER_CLASS = "flex h-14 min-h-[56px] w-full min-w-0 shrink-0 items-center gap-1.5";
const HEADER_PINNED_CLASS = "sticky top-0 z-(--z-bar)";
const HEADER_EDGE_CLASS =
  "pointer-events-none absolute inset-x-0 -bottom-3 h-3 opacity-40 [background-image:var(--scroll-edge-fill)] [mask-image:linear-gradient(to_bottom,black,transparent)]";
const TITLE_CLASS =
  "min-w-0 flex-1 truncate text-(length:--text-title-lg) leading-(--line-height-title-lg) font-semibold tracking-(--tracking-title)";
/* A plain control paints nothing, so it borrows the glass button's box and target: a variant swap
   must not move the title's start edge by the difference between two silhouettes. */
const PLAIN_BACK_CLASS = cn(
  MOBILE_ICON_BOX_CLASS,
  MOBILE_ICON_HIT_CLASS,
  "focus-ring press text-foreground",
);

export function MobileBackHeader({
  title,
  onBack,
  back = "glass",
  backLabel = "Back",
  actions,
  className,
  titleClassName,
  topBar = false,
  sticky = true,
}: MobileBackHeaderProps) {
  const titleNode =
    typeof title === "string" ? (
      <h1 className={cn(TITLE_CLASS, titleClassName)}>{title}</h1>
    ) : (
      <div className={cn("min-w-0 flex-1", titleClassName)}>{title}</div>
    );

  return (
    <header
      data-mobile-page-header=""
      data-mobile-top-bar={topBar ? "" : undefined}
      className={cn(HEADER_CLASS, sticky && HEADER_PINNED_CLASS, className)}
    >
      {back === "glass" ? (
        <MobileGlassIconButton
          label={backLabel}
          icon={ChevronLeft}
          size="primary"
          onClick={onBack}
        />
      ) : (
        <button
          type="button"
          aria-label={backLabel}
          onClick={onBack}
          data-mobile-icon-button="primary"
          data-mobile-icon-surface="plain"
          className={PLAIN_BACK_CLASS}
        >
          <ChevronLeft aria-hidden="true" className={MOBILE_ICON_GLYPH_CLASS} strokeWidth={1.75} />
        </button>
      )}

      {titleNode}

      {actions === undefined ? null : (
        <div className="ms-auto flex shrink-0 items-center gap-[8px]">{actions}</div>
      )}

      {topBar && sticky ? (
        <div data-top-bar-edge aria-hidden="true" className={HEADER_EDGE_CLASS} />
      ) : null}
    </header>
  );
}
