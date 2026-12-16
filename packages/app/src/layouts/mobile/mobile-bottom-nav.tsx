import { Link, useLocation } from "react-router";

import { ConnectWalletMount } from "@/components/connect-wallet-loader";
import { Surface } from "@/components/surface/surface";
import { useWalletAvailable } from "@/components/wallet-provider";
import { isNavActive } from "@/lib/nav-active";
import { MOBILE_TABS } from "@/lib/mobile-page-index";
import { CONNECT_WALLET_KEYS } from "@/stores/use-app-store";

import { MobileMenuSheet } from "./mobile-menu-sheet";

const ROOT_CLASS =
  "fixed inset-x-(--float-inset) bottom-(--nav-bottom) z-(--z-nav) flex h-(--nav-h) items-center gap-(--nav-gap) bg-transparent";

const NAV_CLASS = "flex h-full min-w-0 flex-1 items-center bg-transparent";

const CAPSULE_CLASS = "h-full min-w-0 flex-1 rounded-(--nav-r)!";

const TRACK_CLASS = "grid h-full grid-cols-4 items-stretch px-(--nav-pad) py-(--nav-pad)";

const NAV_SLOT_CLASS =
  "focus-ring motion-control press select-none flex h-full min-h-(--nav-slot-h) min-w-0 flex-col items-center justify-center gap-0.5 rounded-(--row-r) px-1 text-(length:--nav-label) font-medium leading-none text-muted-foreground aria-[current=page]:text-(--selected-ink)";

function scrollActiveTabToTop(): void {
  const shell = document.querySelector('[data-shell="mobile"]');
  const scroller =
    shell?.querySelector<HTMLElement>("[data-mobile-scroll]") ??
    document.querySelector<HTMLElement>("#main-content");
  if (scroller === null || scroller === undefined) return;
  scroller.scrollTop = 0;
}

interface MobileBottomNavProps {
  readonly hidden?: boolean | undefined;
}

export function MobileBottomNav({ hidden = false }: MobileBottomNavProps = {}) {
  const { pathname } = useLocation();
  const walletAvailable = useWalletAvailable();

  return (
    <div
      data-mobile-nav-root=""
      data-mobile-nav=""
      hidden={hidden}
      style={hidden ? { display: "none" } : undefined}
      className={ROOT_CLASS}
    >
      <nav aria-label="Primary" data-mobile-nav="" hidden={hidden} className={NAV_CLASS}>
        <Surface surfaceRole="chrome" className={CAPSULE_CLASS}>
          <div className={TRACK_CLASS}>
            {MOBILE_TABS.map(({ href, label, icon: Icon, matches }) => {
              const active = matches.some((match) => isNavActive(pathname, match));
              return (
                <Link
                  key={href}
                  to={href}
                  aria-current={active ? "page" : undefined}
                  className={NAV_SLOT_CLASS}
                  onClick={(event) => {
                    if (pathname !== href) return;
                    event.preventDefault();
                    scrollActiveTabToTop();
                  }}
                >
                  <Icon aria-hidden="true" className="size-(--nav-icon)" strokeWidth={1.75} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>
        </Surface>
      </nav>

      <MobileMenuSheet />

      {walletAvailable ? <ConnectWalletMount mountKey={CONNECT_WALLET_KEYS.nav} /> : null}
    </div>
  );
}
