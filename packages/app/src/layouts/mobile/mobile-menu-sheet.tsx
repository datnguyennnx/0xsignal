import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router";
import { Menu, X } from "lucide-react";

import { NavIcon } from "@/components/nav-icon";
import {
  registerSheetLayer,
  useScrollLock,
  useSheetDismissal,
  useSheetExit,
  useSheetFocusReturn,
} from "@/components/overlays/sheet-contract";
import { isOverlayOpen } from "@/components/ui/dialog-state";
import { isNavActive } from "@/lib/nav-active";
import { useLightRef } from "@/lib/light/use-light-ref";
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

const TRIGGER_CLASS =
  "focus-ring motion-control press relative flex size-(--nav-h) shrink-0 items-center justify-center rounded-full text-foreground";

const ICON_STACK_CLASS = "relative block size-(--nav-icon)";
const ICON_CLASS = "mobile-nav-icon size-(--nav-icon)";

const ROW_CLASS =
  "focus-ring motion-control press flex min-h-(--row-h) items-center gap-(--space-2) rounded-(--row-r) px-(--space-2) py-(--space-1) text-foreground hover:bg-(--menu-pressed-fill) active:bg-(--menu-pressed-fill) data-active:bg-(--menu-selected-fill)";

const SHEET_CLASS =
  "mobile-menu-sheet fixed inset-x-(--float-inset) bottom-(--sheet-bottom) top-auto z-(--z-nav) m-0 h-fit max-h-(--sheet-max-h) w-auto max-w-none overflow-y-auto overscroll-contain scrollbar-none rounded-(--sheet-r) border-0 bg-(--menu-sheet-fill) p-(--sheet-pad) text-inherit shadow-(--menu-sheet-shadow)";

const SCRIM_CLASS = "mobile-menu-scrim fixed inset-0 z-[calc(var(--z-nav)-1)] bg-(--menu-scrim)";

interface MobileMenuSheetProps {
  readonly active?: boolean | undefined;
}

export function MobileMenuSheet({ active = false }: MobileMenuSheetProps = {}) {
  const { pathname } = useLocation();
  const [openedPathname, setOpenedPathname] = useState<string | null>(null);
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDialogElement | null>(null);
  const lightRef = useLightRef();
  const focusReturn = useSheetFocusReturn();
  const open = openedPathname === pathname;

  const close = useCallback((): void => {
    setOpenedPathname(null);
  }, []);

  const { closing, requestClose, cancelClose, closeNow } = useSheetExit(close);
  const mounted = open || closing;

  const setTriggerRef = useCallback(
    (node: HTMLButtonElement | null): (() => void) => {
      triggerRef.current = node;
      if (node !== null) {
        const shell = node.closest('[data-shell="mobile"]');
        setPortalHost(shell instanceof HTMLElement ? shell : document.body);
      }
      return lightRef(node);
    },
    [lightRef],
  );

  const setPanelRef = useCallback(
    (node: HTMLDialogElement | null) => {
      panelRef.current = node;
      if (node === null) return () => {};
      const releaseLayer = registerSheetLayer(node);
      const releaseFocus = focusReturn.attach(node, triggerRef.current);
      return () => {
        releaseFocus();
        releaseLayer();
      };
    },
    [focusReturn],
  );

  useScrollLock(open);
  useSheetDismissal({
    active: open,
    rootRef: panelRef,
    onDismiss: requestClose,
    blocked: isOverlayOpen,
  });

  useEffect(() => {
    if (!open) return () => {};
    const handlePopState = (): void => {
      closeNow();
    };
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [open, closeNow]);

  useEffect(() => {
    const handleMenuOpen = (): void => {
      cancelClose();
      setOpenedPathname(pathname);
    };
    window.addEventListener(MENU_OPEN_EVENT, handleMenuOpen);
    return () => {
      window.removeEventListener(MENU_OPEN_EVENT, handleMenuOpen);
    };
  }, [pathname, cancelClose]);

  useEffect(() => {
    if (!open) return () => {};
    const firstRow = document.querySelector<HTMLElement>(`#${PANEL_ID} a[href]`);
    firstRow?.focus();
    return () => {};
  }, [open]);

  /* Stay inside the mobile shell so the scrim and sheet share the nav's stacking context. */
  return (
    <>
      <button
        ref={setTriggerRef}
        type="button"
        aria-label={open ? "Close menu" : "Menu"}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? PANEL_ID : undefined}
        data-role="pane"
        data-material={open ? "thick" : "regular"}
        data-elevation={open ? "2" : "1"}
        data-menu-trigger=""
        data-active={active || open || undefined}
        data-open={open || undefined}
        className={TRIGGER_CLASS}
        onClick={() => {
          if (open) {
            requestClose();
            return;
          }
          cancelClose();
          setOpenedPathname(pathname);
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
      </button>

      {mounted && portalHost !== null
        ? createPortal(
            <>
              <div
                data-overlay-backdrop=""
                data-closing={closing || undefined}
                aria-hidden="true"
                className={SCRIM_CLASS}
                onClick={requestClose}
              />
              <dialog
                {...{ open: true }}
                ref={setPanelRef}
                id={PANEL_ID}
                aria-label="Menu"
                data-sheet="menu"
                data-closing={closing || undefined}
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
