import type { ReactNode } from "react";
import { cn } from "cn";
import { useLocation } from "react-router";
import { resolveRouteTitle } from "@/lib/nav-active";

interface PageHeaderProps {
  readonly title?: string;
  readonly subtitle?: ReactNode;
  readonly metric?: ReactNode;
  readonly className?: string;
}

export function PageHeader({ title, subtitle, metric, className }: PageHeaderProps) {
  const { pathname } = useLocation();
  const heading = title ?? resolveRouteTitle(pathname);

  return (
    <div className={cn("flex flex-wrap items-baseline justify-between gap-inline", className)}>
      <div className="flex min-w-0 flex-wrap items-baseline gap-inline">
        <h1 className="text-(length:--text-title-lg) leading-(--line-height-title-lg) font-semibold tracking-(--tracking-title) text-foreground">
          {heading}
        </h1>
        {subtitle !== undefined && (
          <div className="min-w-0 type-label font-medium text-muted-foreground">{subtitle}</div>
        )}
      </div>
      {metric !== undefined && (
        <div className="type-data font-medium tabular-nums text-muted-foreground"> {metric}</div>
      )}
    </div>
  );
}
