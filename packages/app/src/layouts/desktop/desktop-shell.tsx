import type { ReactNode } from "react";
import { Link } from "react-router";

import { Surface } from "@/components/surface/surface";

import { DesktopHeaderNav } from "./header-nav";
import { DesktopHeaderUtilityActions } from "./header-utility-actions";

const SECTION_CLASS = "flex h-(--module-h) items-center rounded-(--module-r) p-(--module-inset)";

const HEADER_ACTIONS_CLASS = `row-actions ${SECTION_CLASS} justify-self-end [--row-actions-gap:var(--header-actions-gap)] [--action-h:var(--header-control-h)] [--icon-btn:var(--header-control-h)] [--icon:1rem]`;

function DesktopHeader() {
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
        <DesktopHeaderNav />
      </Surface>

      <Surface
        surfaceRole="card"
        radius="control"
        shape="capsule"
        data-header-section="actions"
        data-header-actions
        className={HEADER_ACTIONS_CLASS}
      >
        <DesktopHeaderUtilityActions />
      </Surface>
    </header>
  );
}

export function DesktopShell({ children }: { children: ReactNode }) {
  return (
    <div
      data-shell="desktop"
      data-shell-content
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-(--app-page-gap) overflow-hidden p-(--app-page-pad)"
    >
      <div className="flex h-(--app-header-height) w-full min-w-0 shrink-0">
        <DesktopHeader />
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
  );
}
