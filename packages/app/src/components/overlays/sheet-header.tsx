import * as React from "react";
import { cn } from "cn";
import { XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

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

export interface SheetHeaderProps {
  readonly title: React.ReactNode;
  readonly description?: React.ReactNode;
  readonly className?: string;
  readonly action?: React.ReactNode;
}

export function SheetHeader({ title, description, className, action }: SheetHeaderProps) {
  const context = React.useContext(SheetHeaderContext);
  const fallbackTitleId = React.useId();
  const fallbackDescriptionId = React.useId();
  const titleId = context?.titleId ?? fallbackTitleId;
  const descriptionId = context?.descriptionId ?? fallbackDescriptionId;

  return (
    <div
      data-sheet-header
      className={cn(
        "flex shrink-0 items-start justify-between gap-inline px-(--panel-pad) pt-(--space-2) pb-(--space-2)",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-(--space-1)">
        <h2 id={titleId} className="type-title font-semibold text-foreground">
          {title}
        </h2>
        {description !== undefined && (
          <p id={descriptionId} className="type-body text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action ??
        (context !== null && (
          <Button variant="dismiss" size="icon" aria-label="Close" onClick={context.requestClose}>
            <XIcon />
          </Button>
        ))}
    </div>
  );
}
