import { useState } from "react";
import { Link, useLocation } from "react-router";

import { NavActivePill } from "@/components/nav-active-pill";
import { isNavActive } from "@/lib/nav-active";
import { usePreloadOnIntent } from "@/lib/preload-routes";
import { NAV_ROUTES } from "@/lib/routes";

/** Desktop nav links: the selected one takes the shared ink; the pill behind it holds the tint. */
const NAV_LINK_CLASS =
  "focus-ring type-label motion-control press relative inline-flex h-(--header-control-h) shrink-0 items-center rounded-(--r-inner) px-(--control-px) font-semibold text-muted-foreground hover:bg-(--control-hover-bg) hover:text-foreground data-active:text-(--selected-ink)";

export function DesktopHeaderNav() {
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
