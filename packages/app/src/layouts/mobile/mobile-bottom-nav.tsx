import { Link, useLocation } from "react-router";
import { Bell, House, Settings as SettingsIcon, Wallet as WalletIcon } from "lucide-react";

import {
  ConnectWalletMount,
  openConnectWallet,
  warmConnectDialog,
} from "@/components/connect-wallet-loader";
import { Surface } from "@/components/surface/surface";
import { useWalletAvailable } from "@/components/wallet-provider";
import { isNavActive } from "@/lib/nav-active";
import { defaultInstrumentPath } from "@/lib/route-registry";
import { NAV_ROUTES } from "@/lib/routes";
import { CONNECT_WALLET_KEYS } from "@/stores/use-app-store";

import { MobileMenuSheet } from "./mobile-menu-sheet";

const HOME_PATH = defaultInstrumentPath();
const HOME_ROUTE_PATH = "/trade";
const ALERTS_PATH = "/alerts";
const SETTINGS_PATH = "/settings";

const ROOT_CLASS =
  "fixed inset-x-(--float-inset) bottom-(--nav-bottom) z-(--z-nav) flex h-(--nav-h) items-center gap-(--nav-gap) bg-transparent";

const NAV_CLASS = "flex h-full min-w-0 flex-1 items-center bg-transparent";

const CAPSULE_CLASS = "h-full min-w-0 flex-1 rounded-(--nav-r)!";

const TRACK_CLASS = "grid h-full grid-cols-4 items-stretch px-(--nav-pad) py-(--nav-pad)";

const SLOT_CLASS =
  "focus-ring motion-control press select-none flex h-full min-h-(--nav-slot-h) flex-col items-center justify-center gap-0.5 rounded-(--row-r) px-1 text-(length:--nav-label) font-medium leading-none text-muted-foreground aria-[current=page]:bg-(--nav-slot-selected-fill) aria-[current=page]:text-(--selected-ink) aria-[current=page]:shadow-(--selected-shadow)";

interface MobileBottomNavProps {
  readonly hidden?: boolean | undefined;
}

export function MobileBottomNav({ hidden = false }: MobileBottomNavProps = {}) {
  const { pathname } = useLocation();
  const walletAvailable = useWalletAvailable();
  const homeActive = pathname === "/" || isNavActive(pathname, HOME_ROUTE_PATH);
  const menuActive = NAV_ROUTES.some(
    (route) => route.path !== HOME_ROUTE_PATH && isNavActive(pathname, route.path),
  );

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
            <button
              type="button"
              aria-label="Wallet"
              aria-haspopup="dialog"
              className={SLOT_CLASS}
              onPointerDown={warmConnectDialog}
              onClick={() => {
                openConnectWallet(CONNECT_WALLET_KEYS.nav);
              }}
            >
              <WalletIcon aria-hidden="true" className="size-(--nav-icon)" strokeWidth={1.75} />
              <span>Wallet</span>
            </button>

            <Link
              to={ALERTS_PATH}
              aria-current={isNavActive(pathname, ALERTS_PATH) ? "page" : undefined}
              className={SLOT_CLASS}
            >
              <Bell aria-hidden="true" className="size-(--nav-icon)" strokeWidth={1.75} />
              <span>Alerts</span>
            </Link>

            <Link
              to={SETTINGS_PATH}
              aria-current={isNavActive(pathname, SETTINGS_PATH) ? "page" : undefined}
              className={SLOT_CLASS}
            >
              <SettingsIcon aria-hidden="true" className="size-(--nav-icon)" strokeWidth={1.75} />
              <span>Settings</span>
            </Link>

            <Link
              to={HOME_PATH}
              aria-current={homeActive ? "page" : undefined}
              className={SLOT_CLASS}
            >
              <House aria-hidden="true" className="size-(--nav-icon)" strokeWidth={1.75} />
              <span>Home</span>
            </Link>
          </div>
        </Surface>
      </nav>

      <MobileMenuSheet active={menuActive} />

      {walletAvailable ? <ConnectWalletMount mountKey={CONNECT_WALLET_KEYS.nav} /> : null}
    </div>
  );
}
