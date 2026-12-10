import { useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { AppSidePanelProvider } from "@/components/app-side-panel";
import { HeaderNavSheet } from "@/components/header-nav-sheet";
import { NavActivePill } from "@/components/nav-active-pill";
import { SidePanelRegion } from "@/components/side-panel";
import { AmbientCanvas } from "@/components/surface/ambient-canvas";
import { Surface } from "@/components/surface/surface";
import { UserNav } from "@/components/user-nav";
import { isNavActive, resolveRouteTitle } from "@/lib/nav-active";
import { usePreloadOnIntent } from "@/lib/preload-routes";
import { NAV_ROUTES } from "@/lib/routes";

const SECTION_CLASS = "flex h-(--module-h) items-center rounded-(--module-r) p-(--module-inset)";

const HEADER_ACTIONS_CLASS = `row-actions ${SECTION_CLASS} justify-self-end [--row-actions-gap:var(--header-actions-gap)] [--action-h:var(--header-control-h)] [--icon-btn:var(--header-control-h)] [--icon:1rem]`;

const NAV_LINK_CLASS =
  "focus-ring type-label motion-control press relative inline-flex h-(--header-control-h) shrink-0 items-center rounded-(--r-inner) px-(--control-px) font-semibold text-muted-foreground hover:bg-(--control-hover-bg) hover:text-foreground data-active:text-(--selected-ink)";

function MobileHeaderNav() {
  const { pathname } = useLocation();
  const title = resolveRouteTitle(pathname);

  return (
    <div data-header-mobile className="flex min-w-0 items-center gap-(--header-nav-gap) sm:hidden">
      <p data-header-title className="type-label font-semibold text-foreground">
        {title}
      </p>
      <HeaderNavSheet />
    </div>
  );
}

function HeaderNav() {
  const { pathname } = useLocation();
  const onIntent = usePreloadOnIntent();
  const [track, setTrack] = useState<HTMLElement | null>(null);

  return (
    <nav
      aria-label="Primary"
      ref={setTrack}
      className="relative hidden items-center gap-(--header-nav-gap) @min-[64rem]:flex"
    >
      <NavActivePill track={track} />
      {NAV_ROUTES.map((item) => {
        const active = isNavActive(pathname, item.path);
        return (
          <Link
            key={item.path}
            to={item.path}
            data-preload-path={item.path}
            onMouseEnter={onIntent}
            onFocus={onIntent}
            onPointerDown={onIntent}
            aria-current={active ? "page" : undefined}
            data-active={active || undefined}
            className={NAV_LINK_CLASS}
          >
            {item.navLabel}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppHeader() {
  return (
    <header className="@container grid h-full w-full min-w-0 grid-cols-[1fr_auto_1fr] items-center gap-(--module-gap)">
      <Surface
        surfaceRole="card"
        radius="control"
        shape="capsule"
        data-header-section="brand"
        className={`${SECTION_CLASS} justify-self-start`}
      >
        <Link
          to="/"
          className="focus-ring motion-fade flex h-(--header-control-h) shrink-0 items-center rounded-(--r-inner) px-(--control-px)"
        >
          <p className="type-title font-semibold tracking-(--tracking-title)">0xsignal</p>
        </Link>
      </Surface>

      <Surface
        surfaceRole="card"
        radius="control"
        shape="capsule"
        data-header-section="nav"
        className={`${SECTION_CLASS} hidden max-sm:flex justify-self-center @min-[64rem]:flex`}
      >
        <MobileHeaderNav />
        <HeaderNav />
      </Surface>

      <Surface
        surfaceRole="card"
        radius="control"
        shape="capsule"
        data-header-section="actions"
        data-header-actions
        className={HEADER_ACTIONS_CLASS}
      >
        <UserNav />
      </Surface>
    </header>
  );
}

export function MainLayout({ children }: { children: ReactNode }) {
  return (
    <AppSidePanelProvider>
      <div className="flex h-dvh w-full overflow-hidden">
        <AmbientCanvas />
        <a
          href="#main-content"
          className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:top-4 focus-visible:left-4 focus-visible:z-(--z-panel)"
        >
          <Surface
            surfaceRole="control"
            radius="control"
            className="px-(--control-px) py-1 type-control font-medium"
          >
            Skip to content
          </Surface>
        </a>

        <div
          data-shell-content
          className="flex min-h-0 min-w-0 flex-1 flex-col gap-(--app-page-gap) overflow-hidden p-(--app-page-pad)"
        >
          <div className="flex h-(--app-header-height) w-full min-w-0 shrink-0">
            <AppHeader />
          </div>

          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <main
              id="main-content"
              tabIndex={-1}
              className="scrollbar-gutter-stable flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto"
            >
              {children}
            </main>
          </div>
        </div>

        <SidePanelRegion />
      </div>
    </AppSidePanelProvider>
  );
}
