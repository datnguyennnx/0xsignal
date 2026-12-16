import type { ComponentType } from "react";
import { matchPath, redirect, type RouteObject } from "react-router";
import { RouteErrorFallback } from "@/components/error-boundary";
import {
  AssetHydrateFallback,
  AuthHydrateFallback,
  PageHydrateFallback,
} from "@/components/route-fallback";
import { defaultInstrumentPath } from "@/lib/route-registry";
import {
  ROUTE_MANIFEST,
  type PageStem,
  type RouteFallback,
  type RouteManifestEntry,
} from "@/lib/route-manifest";

/** A route page chunk, loaded only when the router first needs it. */
export interface LazyRouteComponent {
  Component: () => Promise<ComponentType>;
}

export interface RouteHandle {
  /** Title before the shared ` | 0xsignal` suffix. Omit when the page owns the title. */
  title?: string;
  /** Manifest page stem, used by the bundle census and preload registry. */
  chunk: PageStem;
  /** Warms this record's chunk on link intent; the idle light preload skips heavy entries. */
  preload: () => Promise<unknown>;
  heavy?: boolean;
}

/** One route, with its page, fallback, title and preload resolved from the manifest entry. */
export interface RouteRecord {
  path: string;
  title?: string;
  navLabel?: string;
  navIcon?: string;
  redirectTo?: string;
  /** `bare` renders outside the main layout; omitted means inside it. */
  shell?: "bare";
  lazy?: LazyRouteComponent;
  hydrateFallback?: ComponentType;
  errorBoundary?: ComponentType;
  handle: RouteHandle;
}

interface PageChunkSpec {
  lazy: LazyRouteComponent;
  preload: () => Promise<unknown>;
  heavy?: boolean;
}

const loadAssetDetail = (): Promise<ComponentType> =>
  import("@/pages/asset-detail").then((m) => m.AssetDetail);

const AssetDetailRoute: LazyRouteComponent = { Component: loadAssetDetail };

/** `/trade` warms the page chunk and its chart, only on trade intent or route load. */
const preloadTrade = (): Promise<unknown> =>
  Promise.all([
    loadAssetDetail(),
    import("@/features/chart/lib/preload-chart").then((module) => module.preloadChartChunk()),
  ]);

function pageRoute(load: () => Promise<ComponentType>): PageChunkSpec {
  return { lazy: { Component: load }, preload: load };
}

/** Loaders and warmers per page stem; the manifest owns which route renders each. */
const PAGE_CHUNKS: Record<PageStem, PageChunkSpec> = {
  "asset-detail": { lazy: AssetDetailRoute, preload: preloadTrade, heavy: true },
  alerts: pageRoute(() => import("@/pages/alerts").then((m) => m.AlertsPage)),
  "auth-callback": pageRoute(() => import("@/pages/auth-callback").then((m) => m.AuthCallbackPage)),
  calendar: pageRoute(() => import("@/pages/calendar").then((m) => m.CalendarPage)),
  "not-found": pageRoute(() => import("@/pages/not-found").then((m) => m.NotFoundPage)),
  portfolio: pageRoute(() => import("@/pages/portfolio").then((m) => m.PortfolioPage)),
  search: pageRoute(() => import("@/pages/search").then((m) => m.SearchPage)),
  settings: pageRoute(() => import("@/pages/settings").then((m) => m.SettingsPage)),
  "whale-detail": pageRoute(() => import("@/pages/whale-detail").then((m) => m.WhaleDetailPage)),
  whales: pageRoute(() => import("@/pages/whales").then((m) => m.WhalesPage)),
};

const HYDRATE_FALLBACKS: Record<RouteFallback, ComponentType> = {
  page: PageHydrateFallback,
  auth: AuthHydrateFallback,
  asset: AssetHydrateFallback,
};

function toRouteRecord(entry: RouteManifestEntry): RouteRecord {
  const chunk = PAGE_CHUNKS[entry.page];
  const { path, title, navLabel, navIcon, redirectTo, shell, fallback } = entry;
  return {
    path,
    ...(title === undefined ? {} : { title }),
    ...(navLabel === undefined ? {} : { navLabel }),
    ...(navIcon === undefined ? {} : { navIcon }),
    ...(redirectTo === undefined ? {} : { redirectTo }),
    ...(shell === undefined ? {} : { shell }),
    ...(redirectTo === undefined ? { lazy: chunk.lazy } : {}),
    hydrateFallback: fallback === undefined ? PageHydrateFallback : HYDRATE_FALLBACKS[fallback],
    errorBoundary: RouteErrorFallback,
    handle: {
      ...(title === undefined ? {} : { title }),
      chunk: entry.page,
      preload: chunk.preload,
      ...(chunk.heavy === true ? { heavy: true } : {}),
    },
  };
}

export const ROUTES: RouteRecord[] = ROUTE_MANIFEST.map((entry) => toRouteRecord(entry));

export type NavRoute = RouteRecord & { navLabel: string; navIcon: string };

export const NAV_ROUTES: NavRoute[] = ROUTES.filter(
  (route): route is NavRoute => route.navLabel !== undefined && route.navIcon !== undefined,
);

/** Longest matching record; redirect prefixes such as `/trade` win only on an exact path. */
export function matchRouteRecord(pathname: string): RouteRecord | undefined {
  let best: RouteRecord | undefined;
  for (const route of ROUTES) {
    if (matchPath({ path: route.path, end: false }, pathname) === null) continue;
    if (best === undefined || route.path.length > best.path.length) best = route;
  }
  return best;
}

function toRouteObject(record: RouteRecord): RouteObject {
  const { path, handle, redirectTo, lazy, hydrateFallback, errorBoundary } = record;
  const base = {
    path,
    handle,
    ...(hydrateFallback === undefined ? {} : { HydrateFallback: hydrateFallback }),
    ...(errorBoundary === undefined ? {} : { ErrorBoundary: errorBoundary }),
  };
  if (redirectTo !== undefined) {
    return { ...base, loader: () => redirect(redirectTo) };
  }
  return { ...base, ...(lazy === undefined ? {} : { lazy }) };
}

const mainRoutes = ROUTES.filter((record) => record.shell !== "bare");
const bareRoutes = ROUTES.filter((record) => record.shell === "bare");

/** One module promise for the whole shell: both layout routes await the same chunk. */
function importAppRouter() {
  return import("@/app-router");
}
let appRouterModule: ReturnType<typeof importAppRouter> | undefined;
const loadAppRouter = (): ReturnType<typeof importAppRouter> =>
  (appRouterModule ??= importAppRouter());

const RootLayoutRoute: LazyRouteComponent = {
  Component: () => loadAppRouter().then((m) => m.RootLayout),
};

const MainLayoutRoute: LazyRouteComponent = {
  Component: () => loadAppRouter().then((m) => m.MainLayoutRoute),
};

/** The data-router tree: a shared root shell, the main layout, and the bare branch. */
export const ROUTE_OBJECTS: RouteObject[] = [
  {
    path: "/",
    lazy: RootLayoutRoute,
    HydrateFallback: PageHydrateFallback,
    ErrorBoundary: RouteErrorFallback,
    children: [
      {
        lazy: MainLayoutRoute,
        children: [
          { index: true, loader: () => redirect(defaultInstrumentPath()) },
          ...mainRoutes.map((record) => toRouteObject(record)),
        ],
      },
      ...bareRoutes.map((record) => toRouteObject(record)),
    ],
  },
];
