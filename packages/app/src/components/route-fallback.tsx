import type { ReactNode } from "react";
import { AssetDetailSkeleton } from "@/components/asset-detail-skeleton";
import { PageLoader } from "@/components/page-loader";
import { Skeleton } from "@/components/ui/skeleton";

export type RouteFallbackKind = "asset-detail" | "page";

/**
 * Generic route shape: the shell header plus page rows, at roughly the height of
 * a real page so the commit does not move the layout.
 */
function PageSkeleton() {
  return (
    <div className="container-fluid flex min-h-full flex-col gap-section">
      <div className="flex min-h-14 items-center justify-between gap-inline md:min-h-0 md:items-baseline">
        <Skeleton className="h-[1.35em] w-40 type-title" />
        <Skeleton className="h-[1.35em] w-28 type-data" />
      </div>
      <Skeleton className="h-control w-full" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-[1.35em] w-full type-data" />
        <Skeleton className="h-[1.35em] w-11/12 type-data" />
        <Skeleton className="h-[1.35em] w-4/5 type-data" />
      </div>
    </div>
  );
}

interface StatusShellProps {
  children: ReactNode;
}

/** `<output>` names the whole skeleton as one loading region. */
function StatusShell({ children }: StatusShellProps) {
  return (
    <output
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading page"
      className="flex min-h-0 flex-1 flex-col"
    >
      {children}
    </output>
  );
}

function RouteFallbackSkeleton({ kind }: { kind: RouteFallbackKind }) {
  return (
    <StatusShell>
      {kind === "asset-detail" ? <AssetDetailSkeleton /> : <PageSkeleton />}
    </StatusShell>
  );
}

/** Cold-start fallback for a page chunk; client navigation keeps the previous screen. */
export function PageHydrateFallback() {
  return <RouteFallbackSkeleton kind="page" />;
}

export function AssetHydrateFallback() {
  return <RouteFallbackSkeleton kind="asset-detail" />;
}

/** The callback performs an exchange before it can render anything of its own. */
export function AuthHydrateFallback() {
  return <PageLoader variant="fullscreen" />;
}
