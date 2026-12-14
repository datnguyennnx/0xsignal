import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import {
  Outlet,
  ScrollRestoration,
  useLocation,
  useMatches,
  useNavigationType,
} from "react-router";
import { NavigationProgress } from "@/components/navigation-progress";
import { MainLayout } from "@/layouts/main-layout";
import { useFormFactor } from "@/lib/form-factor";
import { animateRoute, routeMotionKind } from "@/lib/motion/route-motion";
import { usePreloadRoutes } from "@/lib/preload-routes";

function titleOf(handle: unknown): string | undefined {
  if (typeof handle !== "object" || handle === null || !("title" in handle)) return undefined;
  const value = handle.title;
  return typeof value === "string" ? value : undefined;
}

/** One title effect for the whole app; pages with dynamic titles own them afterwards. */
function DocumentTitle() {
  const matches = useMatches();
  let title: string | undefined;
  for (const match of matches) {
    const matched = titleOf(match.handle);
    if (matched !== undefined) title = matched;
  }

  useEffect(() => {
    if (title !== undefined) document.title = `${title} | 0xsignal`;
  }, [title]);

  return null;
}

/** Shared root: title, progress and scroll restoration wrap both layout branches. */
export function RootLayout() {
  usePreloadRoutes();
  return (
    <>
      <DocumentTitle />
      <NavigationProgress />
      <ScrollRestoration />
      <Outlet />
    </>
  );
}

/**
 * One owner for the page swap. Mobile pushes and pops travel through the shared
 * route vocabulary; desktop swaps instantly and search-only changes belong to
 * the screen that made them, so neither ever stacks a second beat on the page.
 */
function RouteMotion({ children }: { readonly children: ReactNode }) {
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const previousPath = useRef(pathname);
  const isMobile = useFormFactor() !== "expanded";

  useLayoutEffect(() => {
    const changed = previousPath.current !== pathname;
    previousPath.current = pathname;
    if (!isMobile || !changed) return;
    animateRoute(nodeRef.current, routeMotionKind(navigationType));
  }, [isMobile, navigationType, pathname]);

  return (
    <div
      ref={nodeRef}
      data-slot="route-motion"
      className={isMobile ? "flex min-h-0 min-w-0 flex-1 flex-col" : "contents"}
    >
      {children}
    </div>
  );
}

export function MainLayoutRoute() {
  return (
    <MainLayout>
      <RouteMotion>
        <Outlet />
      </RouteMotion>
    </MainLayout>
  );
}
