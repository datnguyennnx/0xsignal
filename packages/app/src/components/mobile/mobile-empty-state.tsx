import type { ReactNode } from "react";
import { cn } from "cn";

interface MobileEmptyStateProps {
  title: string;
  description?: string | undefined;
  action?: ReactNode;
  icon?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function MobileEmptyState({
  title,
  description,
  action,
  icon,
  compact = false,
  className,
}: MobileEmptyStateProps) {
  return (
    <div
      data-slot="mobile-empty-state"
      className={cn(
        "flex min-h-0 w-full flex-1 flex-col items-center justify-center text-center",
        compact ? "gap-1 px-4 py-6" : "gap-2 px-6 py-8",
        className,
      )}
    >
      <div
        className={cn("flex w-full max-w-sm flex-col items-center", compact ? "gap-1" : "gap-1.5")}
      >
        {icon === undefined ? null : (
          <span
            aria-hidden="true"
            className={cn(
              "mb-1 flex shrink-0 items-center justify-center text-muted-foreground",
              compact ? "size-6" : "size-8",
            )}
          >
            {icon}
          </span>
        )}
        <h3
          className={cn(
            "text-balance text-foreground",
            compact ? "type-control font-medium" : "type-title font-semibold",
          )}
        >
          {title}
        </h3>
        {description === undefined || description === "" ? null : (
          <p
            className={cn(
              "text-pretty text-muted-foreground",
              compact ? "type-label" : "type-body",
            )}
          >
            {description}
          </p>
        )}
        {action === undefined ? null : (
          <div
            className={cn("flex shrink-0 items-center justify-center", compact ? "mt-1" : "mt-2")}
          >
            {action}
          </div>
        )}
      </div>
    </div>
  );
}
