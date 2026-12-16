import {
  Bell,
  CalendarDays,
  Fish,
  House,
  Search,
  Settings,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { ROUTE_MANIFEST } from "@/lib/route-manifest";
import { defaultInstrumentPath } from "@/lib/route-registry";

export interface MobilePage {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly icon: LucideIcon;
  readonly href?: string;
  readonly matches?: readonly string[];
  readonly action?: "connect-wallet";
}

export type MobileTab = MobilePage & {
  readonly href: string;
  readonly matches: readonly string[];
};

interface PageMeta {
  readonly description: string;
  readonly icon: LucideIcon;
}

const PAGE_META: Record<string, PageMeta> = {
  "/portfolio": { description: "Positions, orders and performance", icon: Wallet },
  "/whales": { description: "Large-wallet flow and open positions", icon: Fish },
  "/calendar": { description: "Listings, unlocks and market events", icon: CalendarDays },
  "/alerts": { description: "Price and event notifications", icon: Bell },
  "/settings": { description: "Appearance, layout and preferences", icon: Settings },
};

const HOME_TAB: MobileTab = {
  id: "/trade",
  label: "Home",
  description: "Charts, order book and quick trade",
  icon: House,
  href: defaultInstrumentPath(),
  matches: ["/", "/trade"],
};

const SEARCH_PAGE: MobilePage = {
  id: "search",
  label: "Search",
  description: "Markets, pages and features",
  icon: Search,
  href: "/search",
};

const WALLET_PAGE: MobilePage = {
  id: "wallet",
  label: "Wallet",
  description: "Connect and manage the session wallet",
  icon: Wallet,
  action: "connect-wallet",
};

const manifestPages: readonly MobileTab[] = ROUTE_MANIFEST.flatMap((entry) => {
  const meta = PAGE_META[entry.path];
  if (meta === undefined) return [];
  return [
    {
      id: entry.path,
      label: entry.navLabel ?? entry.title ?? entry.path,
      description: meta.description,
      icon: meta.icon,
      href: entry.path,
      matches: [entry.path],
    },
  ];
});

const TAB_ORDER = ["/calendar", "/whales", "/portfolio"];

export const MOBILE_TABS: readonly MobileTab[] = [
  ...TAB_ORDER.flatMap((id) => manifestPages.filter((page) => page.id === id)),
  HOME_TAB,
];

const MENU_ROUTE_ORDER = ["/alerts", "/settings"];

export const MOBILE_MENU_PAGES: readonly MobilePage[] = [
  SEARCH_PAGE,
  WALLET_PAGE,
  ...MENU_ROUTE_ORDER.flatMap((id) => manifestPages.filter((page) => page.id === id)),
];

export const SEARCH_PAGES: readonly MobilePage[] = [HOME_TAB, ...manifestPages, WALLET_PAGE];
