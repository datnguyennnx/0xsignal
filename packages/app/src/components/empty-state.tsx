import { memo, type ReactNode } from "react";
import { Inbox } from "lucide-react";
import { cn } from "cn";

import { surfaceAttrs } from "@/components/surface/surface-attrs";

const BADGE_SURFACE = surfaceAttrs({ role: "well" });

interface EmptyStateProps {
  /** Names the object and the next step; there is no generic fallback. */
  title: string;
  description?: string | undefined;
  className?: string;
  /** Stretch to the parent's box instead of reserving a min-height floor. */
  fill?: boolean;
  action?: ReactNode;
}

export const EmptyState = memo(function EmptyState({
  title,
  description,
  className,
  fill = false,
  action,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-1 flex-col items-center justify-center gap-1 text-center",
        fill
          ? "h-full min-h-0 min-w-0 overflow-y-auto overscroll-none scrollbar-none p-panel"
          : "p-panel min-h-(--empty-min-h)",
        className,
      )}
    >
      {fill && (
        <span
          {...BADGE_SURFACE}
          data-shape="circle"
          className="mb-2 flex size-(--icon-btn) shrink-0 items-center justify-center text-muted-foreground"
        >
          <Inbox className="size-icon" aria-hidden="true" />
        </span>
      )}
      <h3 className="type-control font-medium text-muted-foreground">{title}</h3>
      {description !== undefined && description !== "" && (
        <p
          className={cn(
            "type-body text-muted-foreground",
            fill ? "max-w-full" : "max-w-(--measure-form)",
          )}
        >
          {description}
        </p>
      )}
      {action !== undefined && <div className="mt-2">{action}</div>}
    </div>
  );
});
