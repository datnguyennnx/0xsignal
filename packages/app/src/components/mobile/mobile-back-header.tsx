import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { cn } from "cn";

import { MobileGlassIconButton } from "./mobile-glass-icon-button";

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
}

const HEADER_CLASS =
  "sticky top-0 z-(--z-bar) flex h-14 min-h-[56px] w-full min-w-0 shrink-0 items-center gap-1.5 border-b border-border/50 bg-(--surface-canvas) py-1";
const TITLE_CLASS =
  "min-w-0 flex-1 truncate text-[1.5rem] leading-(--line-height-title-lg) font-semibold tracking-(--tracking-title)";
const PLAIN_BACK_CLASS =
  "focus-ring press hit-area inline-flex size-(--control-h) size-[40px] max-h-[40px] max-w-[40px] min-h-0 min-w-0 shrink-0 items-center justify-center rounded-full text-foreground [--control-h:40px] [--ctl-h:40px]";

export function MobileBackHeader({
  title,
  onBack,
  back = "plain",
  backLabel = "Back",
  actions,
  className,
  titleClassName,
  topBar = false,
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
      className={cn(HEADER_CLASS, className)}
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
          <ChevronLeft aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />
        </button>
      )}

      {titleNode}

      {actions === undefined ? null : (
        <div className="ms-auto flex shrink-0 items-center gap-[8px]">{actions}</div>
      )}
    </header>
  );
}
