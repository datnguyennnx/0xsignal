import * as React from "react";
import { ChevronLeft } from "lucide-react";
import { cn } from "cn";

export interface SheetHeaderContextValue {
  readonly titleId: string;
  readonly descriptionId: string;
  readonly requestClose: () => void;
}

const SheetHeaderContext = React.createContext<SheetHeaderContextValue | null>(null);

interface SheetHeaderProviderProps {
  readonly value: SheetHeaderContextValue;
  readonly children: React.ReactNode;
}

export function SheetHeaderProvider({ value, children }: SheetHeaderProviderProps) {
  return <SheetHeaderContext.Provider value={value}>{children}</SheetHeaderContext.Provider>;
}

const noop = (): void => {};

/** Lets a sheet body dismiss its host without threading a close prop through every row. */
export function useSheetClose(): () => void {
  return React.useContext(SheetHeaderContext)?.requestClose ?? noop;
}

/* A leading step-back control: a plain hit area, so no material sits on the glass header. */
const BACK_CLASS =
  "focus-ring press -ms-2 flex size-(--icon-btn) shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-(--control-hover-bg) hover:text-foreground";

export interface SheetHeaderProps {
  readonly title: React.ReactNode;
  readonly description?: React.ReactNode;
  readonly className?: string;
  readonly action?: React.ReactNode;
  /** Renders a leading back control; omit it and the header keeps its title-first layout. */
  readonly onBack?: () => void;
  readonly backLabel?: string;
  readonly titleClassName?: string;
}

export function SheetHeader({
  title,
  description,
  className,
  action,
  onBack,
  backLabel = "Back",
  titleClassName,
}: SheetHeaderProps) {
  const context = React.useContext(SheetHeaderContext);
  const fallbackTitleId = React.useId();
  const fallbackDescriptionId = React.useId();
  const titleId = context?.titleId ?? fallbackTitleId;
  const descriptionId = context?.descriptionId ?? fallbackDescriptionId;

  return (
    <div
      data-sheet-header
      className={cn(
        "flex shrink-0 items-start gap-inline px-(--panel-pad) pt-(--space-2) pb-(--space-2)",
        className,
      )}
    >
      {onBack !== undefined && (
        <button type="button" aria-label={backLabel} onClick={onBack} className={BACK_CLASS}>
          <ChevronLeft aria-hidden="true" className="size-icon" />
        </button>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-(--space-1)">
        <h2 id={titleId} className={cn("type-title font-semibold text-foreground", titleClassName)}>
          {title}
        </h2>
        {description !== undefined && (
          <p id={descriptionId} className="type-body text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}
