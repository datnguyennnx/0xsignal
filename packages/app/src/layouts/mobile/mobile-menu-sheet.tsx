import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router";
import { ChevronRight, Menu, X } from "lucide-react";

import { openConnectWallet, warmConnectDialog } from "@/components/connect-wallet-loader";
import {
  registerSheetLayer,
  useScrollLock,
  useSheetDismissal,
  useSheetFocusReturn,
  useSheetPresence,
} from "@/components/overlays/sheet-contract";
import { Surface } from "@/components/surface/surface";
import { isOverlayOpen } from "@/components/ui/dialog-state";
import { MOBILE_MENU_PAGES, type MobilePage } from "@/lib/mobile-page-index";
import { CONNECT_WALLET_KEYS } from "@/stores/use-app-store";

const PANEL_ID = "mobile-menu";

const TRIGGER_CLASS =
  "focus-ring motion-control press relative flex size-(--nav-h) shrink-0 items-center justify-center rounded-(--nav-r)! text-foreground";

const BUTTON_TYPE = { type: "button" } as const;

const ICON_STACK_CLASS = "relative block size-(--nav-icon)";
const ICON_CLASS = "mobile-nav-icon size-(--nav-icon)";

const ROW_CLASS =
  "focus-ring motion-control press select-none flex min-h-(--menu-row-h) items-center gap-(--space-2) rounded-(--row-r) px-(--space-2) py-(--space-1) text-foreground hover:bg-(--menu-pressed-fill) active:bg-(--menu-pressed-fill)";

const SHEET_CLASS =
  "origin-bottom-right fixed inset-x-(--float-inset) bottom-(--sheet-bottom) top-auto z-(--z-nav) m-0 h-fit max-h-(--sheet-max-h) w-auto max-w-none overflow-y-auto overscroll-contain scrollbar-none rounded-(--sheet-r) border-0 p-(--sheet-pad) text-inherit";

const SCRIM_CLASS = "fixed inset-0 z-[calc(var(--z-nav)-1)] bg-(--menu-scrim)";

interface PageRowProps {
  readonly page: MobilePage;
}

function PageRow({ page }: PageRowProps) {
  const { icon: Icon, label, description } = page;
  return (
    <>
      <Icon aria-hidden="true" className="size-(--sheet-icon)! [stroke-width:1.5]" />
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span
          data-row-title=""
          className="truncate text-(length:--sheet-title) leading-(--line-height-title) font-medium"
        >
          {label}
        </span>
        <span
          data-row-subtitle=""
          className="truncate text-(length:--sheet-subtitle) leading-(--line-height-body) text-muted-foreground"
        >
          {description}
        </span>
      </span>
      <ChevronRight
        aria-hidden="true"
        className="size-icon-sm shrink-0 text-muted-foreground"
        strokeWidth={1.75}
      />
    </>
  );
}

export function MobileMenuSheet() {
  const { key } = useLocation();
  return <MobileMenuSheetState key={key} />;
}

/*
 * Keying on the location remounts the closed sentinel on every navigation, so a return to the
 * route that was open before leaving cannot revive the sheet.
 */
function MobileMenuSheetState() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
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
      node.querySelector<HTMLElement>("[data-page]")?.focus();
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

  const openPage = useCallback(
    (page: MobilePage): void => {
      setOpenedPathname(null);
      if (page.action === "connect-wallet") {
        openConnectWallet(CONNECT_WALLET_KEYS.nav);
        return;
      }
      if (page.href !== undefined) void navigate(page.href);
    },
    [navigate],
  );

  /* Stay inside the mobile shell so the scrim and sheet share the nav's stacking context. */
  return (
    <>
      <Surface
        as="button"
        surfaceRole="chrome"
        {...BUTTON_TYPE}
        aria-label="Menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? PANEL_ID : undefined}
        data-menu-trigger=""
        data-open={open || undefined}
        className={TRIGGER_CLASS}
        onClick={(event) => {
          const shell = event.currentTarget.closest('[data-shell="mobile"]');
          setPortalHost(shell instanceof HTMLElement ? shell : document.body);
          if (open) {
            setOpenedPathname(null);
            return;
          }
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
                data-light="true"
                data-sheet="menu"
                className={SHEET_CLASS}
              >
                {MOBILE_MENU_PAGES.map((page) => (
                  <button
                    {...BUTTON_TYPE}
                    key={page.id}
                    data-page={page.id}
                    className={ROW_CLASS}
                    onPointerDown={page.action === "connect-wallet" ? warmConnectDialog : undefined}
                    onClick={() => {
                      openPage(page);
                    }}
                  >
                    <PageRow page={page} />
                  </button>
                ))}
              </dialog>
            </>,
            portalHost,
          )
        : null}
    </>
  );
}
