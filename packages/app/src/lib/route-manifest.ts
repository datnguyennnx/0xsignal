/**
 * The route table the app, the build-time preload hint and the auth gate share.
 * React-free by contract: `vite.config.ts` runs it under Node and the auth store
 * imports it, so it must never reach a page component, a store or the router.
 */

/** Page module stems, matching `src/pages/<stem>.tsx`. */
export type PageStem =
  | "alerts"
  | "asset-detail"
  | "auth-callback"
  | "calendar"
  | "login"
  | "not-found"
  | "portfolio"
  | "settings"
  | "whale-detail"
  | "whales";

/** Skeleton a route paints while its chunk loads; the shared page skeleton by default. */
export type RouteFallback = "page" | "auth" | "asset";

export interface RouteManifestEntry {
  /** Router path pattern. */
  readonly path: string;
  /** Page module stem; the preload hint resolves it to the emitted chunk. */
  readonly page: PageStem;
  readonly title?: string;
  readonly navLabel?: string;
  readonly authExempt?: boolean;
  readonly redirectTo?: string;
  /** `bare` renders outside the main layout. */
  readonly shell?: "bare";
  readonly fallback?: RouteFallback;
}

/** Table order is render order; the dynamic trade paths share one page chunk. */
export const ROUTE_MANIFEST: readonly RouteManifestEntry[] = [
  {
    path: "/login",
    page: "login",
    title: "Welcome back",
    authExempt: true,
    shell: "bare",
  },
  {
    path: "/auth/callback",
    page: "auth-callback",
    authExempt: true,
    shell: "bare",
    fallback: "auth",
  },
  { path: "/trade", page: "asset-detail", navLabel: "Trade", redirectTo: "/trade/BTC" },
  { path: "/trade/:base/:quote", page: "asset-detail", fallback: "asset" },
  { path: "/trade/:symbol", page: "asset-detail", fallback: "asset" },
  { path: "/portfolio", page: "portfolio", title: "Portfolio", navLabel: "Portfolio" },
  { path: "/whales", page: "whales", title: "Whales", navLabel: "Whales" },
  { path: "/whales/:address", page: "whale-detail", title: "Whale" },
  { path: "/calendar", page: "calendar", title: "Calendar", navLabel: "Calendar" },
  { path: "/alerts", page: "alerts", title: "Alerts", authExempt: true },
  { path: "/settings", page: "settings", title: "Settings" },
  { path: "*", page: "not-found", title: "Not Found" },
];

interface PreloadPrefix {
  readonly prefix: string;
  readonly page: PageStem;
}

/** A redirect warms nothing, and `*` is not a path prefix. */
function preloadPrefixOf(entry: RouteManifestEntry): string | undefined {
  if (entry.redirectTo !== undefined || !entry.path.startsWith("/")) return undefined;
  const parameter = entry.path.indexOf(":");
  return parameter === -1 ? entry.path : entry.path.slice(0, parameter);
}

const prefixes = new Map<string, PageStem>();
for (const entry of ROUTE_MANIFEST) {
  const prefix = preloadPrefixOf(entry);
  if (prefix !== undefined) prefixes.set(prefix, entry.page);
}

/** URL prefix → page for the modulepreload hint; the longest matching prefix wins. */
export const PRELOAD_PREFIXES: readonly PreloadPrefix[] = [...prefixes].map(([prefix, page]) => ({
  prefix,
  page,
}));

/** Longest prefix matching the pathname, the same rule the injected hint runs. */
export function preloadPrefixFor(pathname: string): PreloadPrefix | undefined {
  let best: PreloadPrefix | undefined;
  for (const entry of PRELOAD_PREFIXES) {
    if (!pathname.startsWith(entry.prefix)) continue;
    if (best === undefined || entry.prefix.length > best.prefix.length) best = entry;
  }
  return best;
}

export const AUTH_EXEMPT_PATHS: readonly string[] = ROUTE_MANIFEST.filter(
  (entry) => entry.authExempt === true,
).map((entry) => entry.path);

const authExemptPaths = new Set(AUTH_EXEMPT_PATHS);

/** Exact match: no exempt route carries a parameter. */
export function isAuthExemptPath(pathname: string): boolean {
  return authExemptPaths.has(pathname);
}
