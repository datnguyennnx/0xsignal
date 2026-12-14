import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router";
import { Menu, X } from "lucide-react";

import { NavIcon } from "@/components/nav-icon";
import {
  registerSheetLayer,
  useScrollLock,
  useSheetDismissal,
  useSheetFocusReturn,
  useSheetPresence,
} from "@/components/overlays/sheet-contract";
import { Surface } from "@/components/surface/surface";
import { isOverlayOpen } from "@/components/ui/dialog-state";
import { isNavActive } from "@/lib/nav-active";
import { NAV_ROUTES } from "@/lib/routes";

const FEATURE_DESCRIPTIONS: Record<string, string> = {
  "/trade": "Charts, order book and quick trade",
  "/portfolio": "Positions, orders and performance",
  "/whales": "Large-wallet flow and open positions",
  "/calendar": "Listings, unlocks and market events",
};

const descriptionFor = (route: (typeof NAV_ROUTES)[number]): string =>
  FEATURE_DESCRIPTIONS[route.path] ?? route.title ?? "Open";

const PANEL_ID = "mobile-feature-menu";
const MENU_OPEN_EVENT = "mobile:menu-open";

/*
 * The trigger is the nav capsule's chrome recipe, and while open it morphs to the sheet's overlay
 * recipe so the control and the surface it opens share one glass tone instead of a second edge.
 */
const TRIGGER_CLASS =
  "focus-ring motion-control press relative flex size-(--nav-h) shrink-0 items-center justify-center rounded-(--nav-r)! text-foreground";

const BUTTON_TYPE = { type: "button" } as const;

const ICON_STACK_CLASS = "relative block size-(--nav-icon)";
const ICON_CLASS = "mobile-nav-icon size-(--nav-icon)";

const ROW_CLASS =
  "focus-ring motion-control press select-none flex min-h-(--row-h) items-center gap-(--space-2) rounded-(--row-r) px-(--space-2) py-(--space-1) text-foreground hover:bg-(--menu-pressed-fill) active:bg-(--menu-pressed-fill) data-active:bg-(--menu-selected-fill)";

const SHEET_CLASS =
  "origin-bottom-right fixed inset-x-(--float-inset) bottom-(--sheet-bottom) top-auto z-(--z-nav) m-0 h-fit max-h-(--sheet-max-h) w-auto max-w-none overflow-y-auto overscroll-contain scrollbar-none rounded-(--sheet-r) border-0 p-(--sheet-pad) text-inherit";

const SCRIM_CLASS = "fixed inset-0 z-[calc(var(--z-nav)-1)] bg-(--menu-scrim)";

interface MobileMenuSheetProps {
  readonly active?: boolean | undefined;
}

export function MobileMenuSheet({ active = false }: MobileMenuSheetProps = {}) {
  const { pathname } = useLocation();
  const [openedPathname, setOpenedPathname] = useState<string | null>(null);
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  const panelRef = useRef<HTMLDialogElement | null>(null);
  const focusReturn = useSheetFocusReturn();
  const open = openedPathname === pathname;
  /* One spring owns the exit in both directions, so a reopen reverses from the value on screen. */
  const { mounted, attachSheet, attachScrim } = useSheetPresence(open);

  const close = useCallback((): void => {
    setOpenedPathname(null);
  }, []);

  const setPanelRef = useCallback(
    (node: HTMLDialogElement | null) => {
      panelRef.current = node;
      attachSheet(node);
      if (node === null) return () => {};
      focusReturn.capture(document.querySelector<HTMLElement>("[data-menu-trigger]"));
      return registerSheetLayer(node, 0, () => {
        close();
        return true;
      });
    },
    [attachSheet, close, focusReturn],
  );

  useEffect(() => {
    if (mounted) return;
    focusReturn.release();
  }, [mounted, focusReturn]);

  useScrollLock(mounted);
  useSheetDismissal({
    active: open,
    rootRef: panelRef,
    onDismiss: close,
    blocked: isOverlayOpen,
  });

  useEffect(() => {
    const handleMenuOpen = (): void => {
      const shell = document.querySelector('[data-shell="mobile"]');
      setPortalHost(shell instanceof HTMLElement ? shell : document.body);
      setOpenedPathname(pathname);
    };
    window.addEventListener(MENU_OPEN_EVENT, handleMenuOpen);
    return () => {
      window.removeEventListener(MENU_OPEN_EVENT, handleMenuOpen);
    };
  }, [pathname]);

  useEffect(() => {
    if (!open || !mounted) return () => {};
    const firstRow = document.querySelector<HTMLElement>(`#${PANEL_ID} a[href]`);
    firstRow?.focus();
    return () => {};
  }, [open, mounted]);

  /* Stay inside the mobile shell so the scrim and sheet share the nav's stacking context. */
  return (
    <>
      <Surface
        as="button"
        surfaceRole={open ? "overlay" : "chrome"}
        {...BUTTON_TYPE}
        aria-label={open ? "Close menu" : "Menu"}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? PANEL_ID : undefined}
        data-menu-trigger=""
        data-active={active || open || undefined}
        data-open={open || undefined}
        className={TRIGGER_CLASS}
        onClick={(event) => {
          const shell = event.currentTarget.closest('[data-shell="mobile"]');
          setPortalHost(shell instanceof HTMLElement ? shell : document.body);
          setOpenedPathname(open ? null : pathname);
        }}
      >
        <span className={ICON_STACK_CLASS}>
          <Menu
            aria-hidden="true"
            className={`${ICON_CLASS} mobile-nav-icon-menu`}
            strokeWidth={1.75}
          />
          <X
            aria-hidden="true"
            className={`${ICON_CLASS} mobile-nav-icon-close`}
            strokeWidth={1.75}
          />
        </span>
      </Surface>

      {mounted && portalHost !== null
        ? createPortal(
            <>
              <div
                ref={attachScrim}
                data-overlay-backdrop=""
                aria-hidden="true"
                className={SCRIM_CLASS}
                onClick={close}
              />
              <dialog
                {...{ open: true }}
                ref={setPanelRef}
                id={PANEL_ID}
                aria-label="Menu"
                data-role="overlay"
                data-material="thick"
                data-sheet="menu"
                className={SHEET_CLASS}
              >
                <div className="flex flex-col gap-1">
                  {NAV_ROUTES.map((route) => {
                    const routeActive = isNavActive(pathname, route.path);
                    return (
                      <Link
                        key={route.path}
                        to={route.path}
                        aria-current={routeActive ? "page" : undefined}
                        data-active={routeActive || undefined}
                        className={ROW_CLASS}
                        onClick={close}
                      >
                        <NavIcon
                          name={route.navIcon}
                          className="size-(--sheet-icon)! [stroke-width:1.5]"
                        />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span
                            data-row-title=""
                            className="text-(length:--sheet-title) leading-(--line-height-title) font-medium"
                          >
                            {route.navLabel}
                          </span>
                          <span
                            data-row-subtitle=""
                            className="text-(length:--sheet-subtitle) leading-(--line-height-body) text-muted-foreground"
                          >
                            {descriptionFor(route)}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </dialog>
            </>,
            portalHost,
          )
        : null}
    </>
  );
}
